import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'
import { currentPublisherClient, declaresCurrentInventory, qualifyCurrentForeignInventory } from '../cockroachdb/currentInventory.js'

export const EMPLOYER_CAREERS_URL = 'https://www.cockroachlabs.com/careers/'
export const CAREERS_URL = 'https://www.cockroachlabs.com/careers/open-positions/'
export const FEED_URL = 'https://boards-api.greenhouse.io/v1/boards/cockroachlabs/jobs?content=true'
const ROOT = new URL(EMPLOYER_CAREERS_URL).origin
const CLIENT_URL = /^https:\/\/www\.cockroachlabs\.com\/_next\/static\/chunks\/9191-[a-f\d]+\.js$/
const ROLE_PATH = '/careers/job/'
const CURRENT_ROLE_PATH = '/careers/jobs'
const digest = body => createHash('sha256').update(body).digest('hex')
const roleURL = (path, id) => `${ROOT}${path}?gh_jid=${id}`

function requireCockroachLabs(condition, message) {
  if (!condition) throw Object.assign(Error(`[cockroachlabs] ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function publisherDocument(html, url, name) {
  const titles = activeHead(html).titles
  if (titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
    throw Object.assign(Error(`[cockroachlabs] HTTP 200 access challenge at ${url}`), {
      httpStatus: 200, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  requireCockroachLabs(isDeepStrictEqual(titles, [name]) && isDeepStrictEqual(canonicals, [url])
    && !document.nodes(node => node.tag === 'base' || node.attrs['http-equiv']?.toLowerCase() === 'refresh').length,
  'Current employer page identity changed')
  return document
}

function nativeInventory(raw) {
  let feed
  try { feed = JSON.parse(raw) } catch { requireCockroachLabs(false, 'Invalid native Greenhouse JSON') }
  const jobs = feed?.jobs
  requireCockroachLabs(!publicAtsInventoryError(feed) && Array.isArray(jobs) && jobs.length <= 5000
    && feed.meta?.total === jobs.length && [feed, feed.meta].every(value => value.hasMore !== true
      && ['next', 'nextPage', 'nextCursor'].every(key => value[key] == null)), 'Native board roster is incomplete')
  requireCockroachLabs(new Set(jobs.map(row => row?.id)).size === jobs.length && jobs.every(row =>
    Number.isSafeInteger(row?.id) && row.id > 0 && row.company_name === 'Cockroach Labs'
    && typeof row.title === 'string' && row.title.trim()
    && [ROLE_PATH, CURRENT_ROLE_PATH].some(path => row.absolute_url === roleURL(path, row.id))),
  'Native board employer, role or application identity changed')
  return { ...feed, jobs: jobs.toSorted((a, b) => a.id - b.id) }
}

export async function runCurrentBoard({ fetchImpl = globalThis.fetch, signal, sourceTimeoutMs = 90000 } = {}, recover) {
  signal?.throwIfAborted()
  requireCockroachLabs(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'Invalid source deadline')
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const receipts = [], permitted = new Set([EMPLOYER_CAREERS_URL])
  const mime = url => url === FEED_URL ? 'application/json' : CLIENT_URL.test(url) ? 'application/javascript' : 'text/html'
  const transport = createHTMLTransport({ expectedContentType: mime,
    validateURL: url => requireCockroachLabs(permitted.has(url), 'Undeclared public request') }, { signal: deadline,
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, init)
      await requireNativeHttpResponse(response, url, { context: 'Cockroach Labs current publisher', signal: init.signal, callerSignal: signal ?? null })
      return response
    },
  })
  const read = async url => {
    const packet = await transport(url)
    const type = packet.headers['content-type']?.split(';')[0].trim().toLowerCase()
    requireCockroachLabs(packet.body.length && (type === mime(url) || CLIENT_URL.test(url) && type === 'text/javascript'), 'Unexpected public response format')
    receipts.push({ url, status: packet.status, sha256: digest(packet.body), bytes: packet.body.length })
    return new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
  }
  const verifyHandoff = async () => {
    permitted.clear()
    permitted.add(EMPLOYER_CAREERS_URL)
    const landing = publisherDocument(await read(EMPLOYER_CAREERS_URL), EMPLOYER_CAREERS_URL, 'Careers at Cockroach Labs')
    const links = landing.nodes(node => node.tag === 'a' && ['/careers/open-positions/', CAREERS_URL].includes(node.attrs.href)
      && landing.text(node) === 'Search open positions')
    requireCockroachLabs(links.length === 1, 'Current employer recruiting handoff changed')
    permitted.add(CAREERS_URL)
    const positions = await read(CAREERS_URL)
    publisherDocument(positions, CAREERS_URL, 'Cockroach Labs - Open positions.')
    const client = currentPublisherClient(positions)
    requireCockroachLabs(CLIENT_URL.test(client), 'Current Open Positions client is unavailable')
    permitted.add(client)
    const code = await read(client)
    requireCockroachLabs(declaresCurrentInventory(code), 'Current Greenhouse client declaration changed')
    permitted.add(FEED_URL)
    return { client, sha256: digest(code) }
  }

  const opening = await verifyHandoff(), feed = nativeInventory(await read(FEED_URL))
  requireCockroachLabs(isDeepStrictEqual(opening, await verifyHandoff()), 'Employer recruiting client changed during verification')
  requireCockroachLabs(isDeepStrictEqual(feed, nativeInventory(await read(FEED_URL))), 'Native board roster changed during verification')
  // The shared worksite proof recognizes the older spelling of the same exact role route.
  // The original publisher URLs remain in the captured native records and job mapping.
  const listed = feed.jobs.filter(row => row.isListed !== false).map(row => ({ ...row, absolute_url: roleURL(ROLE_PATH, row.id) }))
  const foreign = qualifyCurrentForeignInventory({ ...feed, jobs: listed, meta: { ...feed.meta, total: listed.length } })
  const jobs = foreign ? [] : await recover(feed, deadline)
  const mapped = readInventoryEvidence(jobs)
  const unresolvedZero = !foreign && jobs.length === 0
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    ...jobs.nativeCollectionEvidence, source: 'cockroachlabs', nativeRecords: feed.jobs, receipts,
    boardRecordCount: feed.meta.total, boardVacancyCount: foreign?.vacancyCount ?? null,
    generalIntakeIds: foreign?.generalIntakeIds ?? [], countryCounts: foreign?.countryCounts ?? null,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } })
  const status = foreign ? feed.jobs.length ? 'complete-inventory' : 'verified-empty' : unresolvedZero ? 'coverage-gap' : mapped?.status
  return attachInventoryEvidence(jobs, { ...mapped, status,
    surface: FEED_URL, firstParty: true, listingComplete: Boolean(foreign || !unresolvedZero && mapped?.listingComplete), pagesFetched: receipts.length,
    reportedTotal: feed.meta.total, indiaFacetCount: foreign ? 0 : unresolvedZero ? null : mapped?.indiaFacetCount, lifecycleCleanupAllowed: false,
    verifiedAt: new Date().toISOString(), reason: foreign ? 'current-employer-greenhouse-board-with-confirmed-foreign-worksites'
      : mapped?.reason ?? 'current-employer-role-scope-incomplete',
  })
}
