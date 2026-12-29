import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { greenhouseLocationLabels, hasNativeIndiaLocation, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'

export const SOURCE = 'mthree'
export const COMPANY = 'mthree'
export const CAREERS_URL = 'https://mthree.com/careers/'
const FEED_BASE = 'https://boards-api.greenhouse.io/v1/boards/mthree/jobs'
export const FEED_URL = FEED_BASE + '?content=true'
const EMBED_URL = 'https://boards.greenhouse.io/embed/job_board/js?for=mthree'
const locationAliases = new Map([['UK', 'United Kingdom'], ['USA', 'United States'], ['Hong Kong', 'Hong Kong']])
const employerPosting = id => `https://mthree.com/careers/job/?gh_jid=${id}`
const native = createPublishingGapAtsScraper({ source: SOURCE, companyName: COMPANY, companyDomain: 'mthree.com',
  companyCareerPage: CAREERS_URL, atsPlatform: 'greenhouse', boardToken: SOURCE })

function requireMthree(condition, message) {
  if (!condition) throw Object.assign(Error(`[mthree] ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function readPublisher(html) {
  const titles = activeHead(html).titles
  if (titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
    throw Object.assign(Error('[mthree] HTTP 200 access challenge at the employer Careers page'), {
      httpStatus: 200, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  const doc = readNativeDocument(html)
  const links = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const sections = doc.nodes(node => node.tag === 'section' && node.attrs.id === 'jobs')
  const scripts = doc.nodes(node => node.tag === 'script' && /greenhouse\.io\//i.test(node.attrs.src ?? ''))
  requireMthree(isDeepStrictEqual(links, [CAREERS_URL]) && isDeepStrictEqual(titles, ['Career Opportunities for Graduates & Professionals | mthree'])
    && !doc.nodes(node => node.tag === 'base' || node.attrs['http-equiv']?.toLowerCase() === 'refresh').length
    && sections.length === 1 && scripts.length === 1 && isDeepStrictEqual({ ...scripts[0].attrs }, { src: EMBED_URL }),
  'Current employer Careers or Greenhouse client declaration changed')
  const containers = doc.nodes(node => node.attrs.id === 'grnhse_app')
  const parent = doc.nodes(node => node.children?.includes(containers[0]) && node.children.includes(scripts[0]), sections[0])
  requireMthree(containers.length === 1 && parent.length === 1 && doc.nodes(node => node.tag === 'a' && node.attrs.href === '#jobs').length,
    'Current visible jobs handoff changed')
}

function readJSON(body) {
  try { return JSON.parse(body) } catch { requireMthree(false, 'Invalid native public JSON') }
}

function readFeed(text) {
  const feed = readJSON(text), jobs = feed?.jobs
  requireMthree(!publicAtsInventoryError(feed) && Array.isArray(jobs) && feed.meta?.total === jobs.length
    && [feed, feed.meta].every(value => value.hasMore !== true && ['next', 'nextPage', 'nextCursor'].every(key => value[key] == null)),
  'Native posted total does not reconcile')
  requireMthree(new Set(jobs.map(row => row?.id)).size === jobs.length && jobs.every(row =>
    Number.isSafeInteger(row?.id) && row.id > 0 && row.company_name === COMPANY && typeof row.title === 'string' && row.title.trim()
    && row.absolute_url === employerPosting(row.id)), 'Native role employer, identity or application URL changed')
  return { ...feed, jobs: jobs.toSorted((a, b) => a.id - b.id) }
}

function singleCountry(label) {
  const explicit = locationAliases.get(label) || nativeLocationCountryName(label)
  if (hasNativeIndiaLocation(label)) return (!explicit && !label.includes(',')) || explicit === 'India' ? 'India' : null
  return explicit
}

function countriesFor(label) {
  const countries = label.split(/\s*;\s*/).map(singleCountry)
  return countries.length && countries.every(Boolean) ? [...new Set(countries)] : []
}

function requiresRoleDetail(row) {
  const office = row.offices?.[0]
  if (row.offices?.length !== 1 || !office) return null
  if (row.location?.name === 'Montreal, QC' && office.id === 4006531006 && office.location === 'Montréal, Quebec, Canada') return 'Canada'
  if (row.location?.name === 'New York, NY' && office.id === 4003863006 && office.name === 'USA' && office.location === null) return 'United States'
  if (row.location?.name === 'Hungary' && office.id === 4003899006 && office.name === 'EMEA' && office.location === null) return 'Hungary'
  return null
}

function detailMatches(row, detail) {
  return !publicAtsInventoryError(detail) && ['id', 'internal_job_id', 'company_name', 'title', 'absolute_url', 'content',
    'first_published', 'updated_at', 'location', 'offices', 'metadata'].every(key => isDeepStrictEqual(row[key], detail?.[key]))
}

async function qualifyRole(row, readDetail) {
  const location = row.location?.name, qualified = requiresRoleDetail(row)
  const url = qualified ? `${FEED_BASE}/${row.id}` : null
  const witness = url ? detailMatches(row, readJSON(await readDetail(url))) : false
  const countries = witness ? [qualified] : typeof location === 'string' ? countriesFor(location) : []
  const projected = witness ? { ...row, location: { name: qualified },
    offices: row.offices.map(office => ({ ...office, location: qualified })) } : row
  const known = countries.length && (!qualified || witness) && !hasUnhandledGreenhouseGeography(row)
    && greenhouseLocationLabels(projected).every(label => {
      const values = countriesFor(label)
      return values.length && values.every(value => countries.includes(value))
    })
  return { id: row.id, location, countries: known ? countries : [], indiaScope: known ? countries.includes('India') : null,
    nativeDetailURL: witness ? url : null }
}

export async function run({ fetchImpl = globalThis.fetch, signal, sourceTimeoutMs = 90000 } = {}) {
  signal?.throwIfAborted()
  requireMthree(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'Invalid source deadline')
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const receipts = [], permitted = new Set([CAREERS_URL])
  const mime = url => url === CAREERS_URL ? 'text/html' : 'application/json'
  const transport = createHTMLTransport({ expectedContentType: mime,
    validateURL: url => requireMthree(permitted.has(url), 'Undeclared public read URL') }, { signal: deadline,
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, init)
      await requireNativeHttpResponse(response, url, { context: 'mthree current publisher', signal: init.signal, callerSignal: signal ?? null })
      return response
    },
  })
  const read = async url => {
    const packet = await transport(url)
    requireMthree(packet.body.length && packet.headers['content-type']?.split(';')[0].trim().toLowerCase() === mime(url), 'Unexpected public response format')
    receipts.push({ url, status: packet.status, bytes: packet.body.length, sha256: createHash('sha256').update(packet.body).digest('hex') })
    return new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
  }

  readPublisher(await read(CAREERS_URL))
  permitted.add(FEED_URL)
  const feed = readFeed(await read(FEED_URL))
  const roles = []
  for (const row of feed.jobs.filter(row => !isGreenhouseProspectPost(row) && row.isListed !== false)) {
    roles.push(await qualifyRole(row, url => { permitted.add(url); return read(url) }))
  }
  readPublisher(await read(CAREERS_URL))
  requireMthree(isDeepStrictEqual(feed, readFeed(await read(FEED_URL))), 'Current native role roster changed during verification')

  const located = new Map(roles.filter(role => role.indiaScope === true).map(role => [String(role.id), role]))
  const candidates = feed.jobs.filter(row => located.has(String(row.id)))
  const jobs = candidates.length ? await native.run({ signal: deadline, fetchJson: async url => {
    requireMthree(url === FEED_URL, 'Mapping requested an undeclared native board')
    return { ...feed, jobs: candidates, meta: { ...feed.meta, total: candidates.length } }
  } }) : []
  const held = roles.filter(role => role.indiaScope === null).length
  const complete = held === 0 && jobs.length === located.size && jobs.every(job => job.sourceListingComplete !== false && hasSourceDescription(job))
  for (const job of jobs) Object.assign(job, { sourceLocationEvidence: located.get(String(job.jobId)), sourceScopeComplete: false,
    lifecycleCleanupAllowed: false, ...(complete ? {} : { sourceListingComplete: false }) })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...jobs.nativeCollectionEvidence,
    source: SOURCE, roles, receipts, nativeRecords: feed.jobs, boardPublicPostings: roles.length,
    configuredBoardIndiaTotal: held ? null : located.size, indiaScopeHolds: held,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { status: complete ? feed.jobs.length ? 'complete-inventory' : 'verified-empty' : 'coverage-gap',
    surface: FEED_URL, firstParty: true, listingComplete: complete, pagesFetched: receipts.length, reportedTotal: feed.meta.total,
    indiaFacetCount: held ? null : located.size, lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
    reason: complete ? 'current-mthree-native-board-with-verified-role-worksites' : 'mthree-native-role-worksite-or-description-unresolved',
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
