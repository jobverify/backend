import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { normalizeCountry, readAppData } from '../../scraper-support/shared/ashbyPairNative20261027.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'

const CAREERS_URL = 'https://www.docker.com/career-openings/'
const EMBED_URL = 'https://jobs.ashbyhq.com/docker/embed'
const FEED_URL = 'https://api.ashbyhq.com/posting-api/job-board/docker'
const ROLE_ID = 'f50260bc-5da2-475d-bc4b-172ad7c5aa01'
const ROLE_URL = `https://jobs.ashbyhq.com/docker/${ROLE_ID}`
const SECONDARY = 'San Jose, CA'
const US = 'United States'
const postal = address => address?.postalAddress ?? address ?? {}

function requireDocker(condition, message) {
  if (!condition) throw Object.assign(Error(`[docker] ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function publicDocument(html, url) {
  const titles = activeHead(html).titles
  if (titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
    throw Object.assign(Error(`[docker] HTTP 200 access challenge at ${url}`), {
      httpStatus: 200, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  const doc = readNativeDocument(html)
  requireDocker(!doc.nodes(node => node.tag === 'base' || node.attrs['http-equiv']?.toLowerCase() === 'refresh').length,
    'Public page changed its URL context')
  return { doc, titles }
}

function verifyPublisher(html) {
  const { doc, titles } = publicDocument(html, CAREERS_URL)
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const scripts = doc.nodes(node => node.tag === 'script' && /ashbyhq\.com\//i.test(node.attrs.src ?? ''))
  requireDocker(isDeepStrictEqual(titles, ['Docker Careers | Opportunities Available | Docker'])
    && isDeepStrictEqual(canonicals, [CAREERS_URL]) && scripts.length === 1
    && isDeepStrictEqual({ ...scripts[0].attrs }, { src: EMBED_URL }), 'Current employer Careers or declared Ashby embed changed')
}

function parseFeed(raw) {
  let feed
  try { feed = JSON.parse(raw) } catch { requireDocker(false, 'Invalid native public JSON') }
  const rows = feed?.jobs
  requireDocker(!publicAtsInventoryError(feed) && feed?.apiVersion === '1' && Array.isArray(rows)
    && feed.hasMore !== true && ['next', 'nextPage', 'nextCursor'].every(key => feed[key] == null), 'Native board response is incomplete')
  requireDocker(new Set(rows.map(row => row?.id)).size === rows.length && rows.every(row => row && typeof row.isListed === 'boolean'
    && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(row.id)
    && (!row.isListed || row.jobUrl === `https://jobs.ashbyhq.com/docker/${row.id}` && row.applyUrl === `${row.jobUrl}/application`)),
  'Native role identity or application URL changed')
  return { ...feed, jobs: rows.toSorted((left, right) => left.id.localeCompare(right.id)) }
}

const missingRegion = row => row.id === ROLE_ID && row.isListed && row.workplaceType === 'Remote'
  && row.jobUrl === ROLE_URL && Array.isArray(row.secondaryLocations)
  && row.secondaryLocations.some(site => site?.location === SECONDARY && site.address === null)

function verifyRoleCountry(html, row) {
  const { doc } = publicDocument(html, ROLE_URL)
  const scripts = doc.nodes(node => node.tag === 'script' && !node.attrs.src && !Object.hasOwn(node.attrs, 'nomodule')
    && /^(?:|module|(?:text|application)\/javascript)$/i.test(node.attrs.type || '')
    && /window\.__appData\s*=/.test(node.raw ?? ''))
  const schemas = doc.nodes(node => node.tag === 'script' && !node.attrs.src && /^application\/ld\+json$/i.test(node.attrs.type || ''))
  if (scripts.length !== 1 || schemas.length !== 1) return null
  let data, schema
  try {
    data = readAppData(scripts[0].raw)
    schema = JSON.parse(schemas[0].raw)
  } catch { return null }
  const detail = data?.posting
  if (data?.environment !== 'production' || data.maintenanceMode !== false || data.schedulingMaintenanceMode !== false
    || data.organization?.hostedJobsPageSlug !== 'docker' || data.organization.name !== 'Docker'
    || detail?.id !== row.id || detail.isListed !== true || detail.isConfidential !== false || detail.title !== row.title
    || detail.locationName !== row.location || detail.workplaceType !== row.workplaceType || detail.descriptionHtml !== row.descriptionHtml
    || !isDeepStrictEqual(detail.secondaryLocationNames, row.secondaryLocations.map(site => site.location))
    || schema?.['@type'] !== 'JobPosting' || schema.identifier?.value !== row.id || schema.identifier?.name !== 'Docker'
    || schema.hiringOrganization?.name !== 'Docker' || schema.title !== row.title || schema.description !== row.descriptionHtml
    || schema.jobLocationType !== 'TELECOMMUTE' || schema.applicantLocationRequirements?.['@type'] !== 'Country'
    || normalizeCountry(schema.applicantLocationRequirements.name) !== US || normalizeCountry(schema.jobLocation?.address?.addressCountry) !== US) return null
  const referenced = [postal(row.address).addressCountry, postal(detail.locationAddress).addressCountry,
    ...row.secondaryLocations.map(site => postal(site.address).addressCountry)].filter(Boolean)
  return referenced.every(value => normalizeCountry(value) === US) ? { roleId: row.id, url: ROLE_URL, location: SECONDARY, country: US } : null
}

export async function runDockerBoard(provider, { fetchImpl = globalThis.fetch, signal, sourceTimeoutMs = 90000 } = {}) {
  signal?.throwIfAborted()
  requireDocker(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'Invalid source deadline')
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const receipts = [], permitted = new Set([CAREERS_URL])
  const mime = url => url === FEED_URL ? 'application/json' : 'text/html'
  const transport = createHTMLTransport({ expectedContentType: mime,
    validateURL: url => requireDocker(permitted.has(url), 'Undeclared public read URL') }, { signal: deadline,
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, init)
      await requireNativeHttpResponse(response, url, { context: 'Docker current publisher', signal: init.signal, callerSignal: signal ?? null })
      return response
    },
  })
  const read = async url => {
    const packet = await transport(url)
    requireDocker(packet.body.length && packet.headers['content-type']?.split(';')[0].trim().toLowerCase() === mime(url), 'Unexpected public response format')
    receipts.push({ url, status: packet.status, sha256: createHash('sha256').update(packet.body).digest('hex'), bytes: packet.body.length })
    return new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
  }

  verifyPublisher(await read(CAREERS_URL))
  permitted.add(FEED_URL)
  const feed = parseFeed(await read(FEED_URL)), unresolved = feed.jobs.find(missingRegion)
  let worksite = null
  if (unresolved) {
    permitted.add(ROLE_URL)
    worksite = verifyRoleCountry(await read(ROLE_URL), unresolved)
  }
  verifyPublisher(await read(CAREERS_URL))
  const closing = parseFeed(await read(FEED_URL))
  requireDocker(isDeepStrictEqual(feed, closing), 'Current native board changed during verification')
  if (unresolved) {
    const closingRole = closing.jobs.find(row => row.id === unresolved.id)
    requireDocker(isDeepStrictEqual(worksite, verifyRoleCountry(await read(ROLE_URL), closingRole)),
      'Published secondary worksite changed during verification')
  }

  const corrected = worksite ? { ...feed, jobs: feed.jobs.map(row => row === unresolved ? { ...row,
    secondaryLocations: row.secondaryLocations.map(site => site.location === SECONDARY && site.address === null
      ? { ...site, address: { postalAddress: { addressCountry: worksite.country } } } : site) } : row) } : feed
  const jobs = await createPublishingGapAtsScraper({ source: provider.source, companyName: provider.companyName,
    companyCareerPage: CAREERS_URL, companyDomain: provider.companyDomain, atsPlatform: 'ashby', boardToken: 'docker' }).run({
    signal: deadline, fetchJson: async url => {
      requireDocker(url === FEED_URL, 'Mapping requested an undeclared native board')
      return corrected
    },
  })
  const evidence = readInventoryEvidence(jobs), original = new Map(feed.jobs.map(row => [String(row.id), row]))
  for (const job of jobs) Object.assign(job, { nativeSourceRecord: original.get(String(job.jobId)), sourceScopeComplete: false, lifecycleCleanupAllowed: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...jobs.nativeCollectionEvidence,
    nativeRecords: feed.jobs, nativePayload: feed, verifiedWorksites: worksite ? [worksite] : [], receipts,
    configuredBoardTotal: feed.jobs.filter(row => row.isListed).length,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { ...evidence, pagesFetched: receipts.length, lifecycleCleanupAllowed: false,
    reason: evidence?.listingComplete ? 'current-docker-ashby-roster-and-published-country-scope' : evidence?.reason,
  })
}
