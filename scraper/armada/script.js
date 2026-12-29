import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { greenhouseLocationLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'

export const SOURCE = 'armada'
export const COMPANY = 'Armada'
export const CAREERS_URL = 'https://www.armada.ai/careers'
const ROOT = new URL(CAREERS_URL).origin
const CLIENT_PATH = '/_next/static/chunks/pages/careers-030f1b4ca8eff73f.js'
const CLIENT_URL = ROOT + CLIENT_PATH
const CLIENT_SHA256 = '895371b7c851a7366de0ae54bc25b2411577001788bef35d8879f2f687de8546'
const ROSTER_URL = ROOT + '/api/careers'
const FEED_URL = 'https://boards-api.greenhouse.io/v1/boards/armada/jobs?content=true'
const SF = 'San Francisco, California Office (HQ)'
const BELLEVUE = 'Bellevue Office, Sunset Corporate Campus'
const IRELAND = 'Ireland (Remote)'
const UK = 'United Kingdom (Remote)'
const US = 'United States'
const US_REMOTE = 'United States (Remote)'
const ROLE_FIELDS = ['id', 'title', 'company_name', 'absolute_url', 'location', 'offices', 'metadata', 'content',
  'internal_job_id', 'requisition_id', 'first_published', 'updated_at', 'application_deadline', 'departments']
const roleURL = id => `https://job-boards.greenhouse.io/armada/jobs/${id}`
const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const digest = value => createHash('sha256').update(value).digest('hex')
const country = value => nativeLocationCountryName(text(value).replace(/\s+\(Remote\)$/i, ''))
const native = createPublishingGapAtsScraper({ source: SOURCE, companyName: COMPANY, companyDomain: 'armada.ai',
  companyCareerPage: CAREERS_URL, atsPlatform: 'greenhouse', boardToken: SOURCE })

function requireArmada(condition, message) {
  if (!condition) throw Object.assign(Error(`[armada] ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function publicDocument(html, url) {
  const titles = activeHead(html).titles
  if (titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
    throw Object.assign(Error(`[armada] HTTP 200 access challenge at ${url}`), {
      httpStatus: 200, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  const doc = readNativeDocument(html)
  const links = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  requireArmada(links.length === 1 && (links[0] === url || url === links[0]?.replace(/^http:/, 'https:'))
    && !doc.nodes(node => node.tag === 'base' || node.attrs['http-equiv']?.toLowerCase() === 'refresh').length,
  'Current public page identity changed')
  return { doc, titles }
}

function readJSON(body) {
  try { return JSON.parse(body) } catch { requireArmada(false, 'Invalid public JSON response') }
}

function verifyClientDeclaration(html) {
  const { doc, titles } = publicDocument(html, CAREERS_URL)
  const scripts = doc.nodes(node => node.tag === 'script' && /^\/_next\/static\/chunks\/pages\/careers-[a-f\d]+\.js$/i.test(node.attrs.src ?? ''))
  const routes = doc.nodes(node => node.tag === 'script' && node.attrs.id === '__NEXT_DATA__' && node.attrs.type === 'application/json')
  requireArmada(isDeepStrictEqual(titles, ['Armada Careers']) && doc.nodes(node => node.attrs.id === 'jobs').length === 1
    && routes.length === 1 && readJSON(routes[0].raw)?.page === '/careers'
    && scripts.length === 1 && scripts[0].attrs.src === CLIENT_PATH && /^([a-f\d]{24}-)?text\/javascript$/i.test(scripts[0].attrs.type)
    && !Object.hasOwn(scripts[0].attrs, 'nomodule') && !Object.hasOwn(scripts[0].attrs, 'onload'), 'Current Careers client declaration changed')
}

function readRoster(raw) {
  const feed = readJSON(raw), rows = feed?.jobs
  requireArmada(!publicAtsInventoryError(feed) && Array.isArray(rows) && feed.meta?.total === rows.length
    && [feed, feed.meta].every(item => item.hasMore !== true && ['next', 'nextPage', 'nextCursor'].every(key => item[key] == null)),
  'Current published roster is incomplete')
  requireArmada(new Set(rows.map(row => row?.id)).size === rows.length && rows.every(row => Number.isSafeInteger(row?.id)
    && row.id > 0 && row.company_name === COMPANY && text(row.title) && row.absolute_url === roleURL(row.id)), 'Public role identity or employer mismatch')
  return rows.toSorted((left, right) => left.id - right.id)
}

function sameRoles(left, right) {
  return left.length === right.length && left.every((row, index) => ROLE_FIELDS.every(name => isDeepStrictEqual(row[name], right[index][name])))
}

function authoredBody(row, html) {
  const { doc } = publicDocument(html, row.absolute_url)
  const titles = doc.nodes(node => node.tag === 'h1' && doc.text(node).trim() === text(row.title))
  const places = doc.nodes(node => doc.hasClass(node, 'job__location')).map(node => text(doc.text(node)))
  const descriptions = doc.nodes(node => doc.hasClass(node, 'job__description'))
  requireArmada(titles.length === 1 && isDeepStrictEqual(places, [text(row.location?.name)]) && descriptions.length === 1,
    'The exact hosted role title, location or description changed')
  return text(doc.text(descriptions[0]))
}

function officeCountry(label, offices) {
  const matching = offices.filter(office => text(office?.name) === label).map(office => country(office?.location))
  return matching.length && matching.every(value => value && value === matching[0]) ? matching[0] : null
}

async function qualifyRole(row, readRole) {
  const location = text(row.location?.name), metadata = Array.isArray(row.metadata) ? row.metadata : []
  const declared = metadata.filter(entry => entry?.name === 'Work Location')
  const workLocation = declared.length === 1 ? text(declared[0].value) : ''
  const offices = Array.isArray(row.offices) ? row.offices : []
  const withoutWorkLocation = { ...row, metadata: metadata.filter(entry => entry?.name !== 'Work Location') }
  const normalCountry = label => country(label) || officeCountry(label, offices)
  const otherLocationFields = greenhouseLocationLabels({ ...withoutWorkLocation, offices: [] }).filter(label => label !== location)
  const officeCountries = offices.map(office => normalCountry(text(office?.location || office?.name)))
  let worksite = normalCountry(location), relatedWork = normalCountry(workLocation), proofURL = null
  const exactIreland = row.id === 5446182008 && location === IRELAND && workLocation === UK && offices.length === 1
    && offices[0]?.id === 4066647008 && offices[0].name === UK && offices[0].location === null
  const exactUSOverlap = (row.id === 5213623008 && location === SF && workLocation === BELLEVUE)
    || ([5485905008, 5400287008].includes(row.id) && location === BELLEVUE && workLocation === US_REMOTE)
  if (exactIreland || exactUSOverlap) {
    const authored = authoredBody(row, await readRole(row.absolute_url))
    if (exactIreland && /\bLocation\s*:?\s*Dublin,\s*Ireland\b/i.test(authored)) {
      worksite = 'Ireland'
      proofURL = row.absolute_url
    } else if (exactUSOverlap && relatedWork === US && officeCountries.every(value => value === US)
      && (location === BELLEVUE || /San Francisco Presidio HQ or Bellevue, WA \(on-site\)/i.test(authored))) {
      worksite = US
      proofURL = row.absolute_url
    }
  }
  const aligned = exactIreland && proofURL || worksite && relatedWork === worksite && officeCountries.every(value => value === worksite)
  const complete = aligned && (location === workLocation || proofURL) && Array.isArray(row.offices) && declared.length === 1
    && !hasUnhandledGreenhouseGeography(withoutWorkLocation) && otherLocationFields.every(label => normalCountry(label) === worksite)
  return { id: row.id, location, workLocation, country: complete ? worksite : null,
    indiaScope: complete ? worksite === 'India' : null, authoredRoleURL: proofURL }
}

export async function run({ fetchImpl = globalThis.fetch, signal, sourceTimeoutMs = 90000 } = {}) {
  signal?.throwIfAborted()
  requireArmada(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'Invalid source deadline')
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const permitted = new Set([CAREERS_URL]), receipts = []
  const mime = url => url === ROSTER_URL || url === FEED_URL ? 'application/json' : url === CLIENT_URL ? 'application/javascript' : 'text/html'
  const transport = createHTMLTransport({ expectedContentType: mime,
    validateURL: url => requireArmada(permitted.has(url), 'Undeclared public read URL') }, { signal: deadline,
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, init)
      await requireNativeHttpResponse(response, url, { context: 'Armada current publisher', signal: init.signal, callerSignal: signal ?? null })
      return response
    },
  })
  const read = async url => {
    const packet = await transport(url)
    requireArmada(packet.body.length && packet.headers['content-type']?.split(';')[0].trim().toLowerCase() === mime(url), 'Unexpected public response format')
    receipts.push({ url, status: packet.status, bytes: packet.body.length, sha256: digest(packet.body) })
    return new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
  }
  const snapshot = async () => {
    verifyClientDeclaration(await read(CAREERS_URL))
    permitted.add(CLIENT_URL)
    requireArmada(digest(await read(CLIENT_URL)) === CLIENT_SHA256, 'Reviewed Careers jobs client program changed')
    permitted.add(ROSTER_URL)
    const published = readRoster(await read(ROSTER_URL))
    permitted.add(FEED_URL)
    const board = readRoster(await read(FEED_URL))
    requireArmada(sameRoles(published, board), 'Current employer and native Greenhouse rosters disagree')
    return board
  }

  const board = await snapshot(), roles = []
  for (const row of board.filter(row => row.isListed !== false && !isGreenhouseProspectPost(row))) {
    roles.push(await qualifyRole(row, url => { permitted.add(url); return read(url) }))
  }
  requireArmada(sameRoles(board, await snapshot()), 'Current published roster changed during verification')
  const india = new Map(roles.filter(role => role.indiaScope === true).map(role => [String(role.id), role]))
  const original = new Map(board.map(row => [String(row.id), row]))
  const candidates = board.filter(row => india.has(String(row.id)))
    .map(row => ({ ...row, metadata: row.metadata.filter(entry => entry?.name !== 'Work Location') }))
  const jobs = candidates.length ? await native.run({ signal: deadline, fetchJson: async url => {
    requireArmada(url === FEED_URL, 'Mapping requested an undeclared native board')
    return { jobs: candidates, meta: { total: candidates.length } }
  } }) : []
  const held = roles.filter(role => role.indiaScope === null).length
  const complete = held === 0 && jobs.length === india.size && jobs.every(job => job.sourceListingComplete !== false && hasSourceDescription(job))
  for (const job of jobs) Object.assign(job, { nativeSourceRecord: original.get(String(job.jobId)),
    sourceLocationEvidence: india.get(String(job.jobId)), sourceScopeComplete: false,
    lifecycleCleanupAllowed: false, ...(complete ? {} : { sourceListingComplete: false }) })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...jobs.nativeCollectionEvidence,
    source: SOURCE, roles, receipts, nativeRecords: board, configuredBoardTotal: roles.length, indiaScopeHolds: held,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { status: complete ? board.length ? 'complete-inventory' : 'verified-empty' : 'coverage-gap',
    surface: ROSTER_URL, firstParty: true, listingComplete: complete, pagesFetched: receipts.length, reportedTotal: board.length,
    indiaFacetCount: held ? null : india.size, lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
    reason: complete ? 'matched-armada-publisher-and-native-rosters-with-confirmed-worksites' : 'armada-country-or-detail-scope-unresolved',
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
