import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { qualifyMonzoWorksites } from './currentScope.js'

const SOURCE = 'monzo'
const CAREERS = 'https://monzo.com/careers?gh_jid=6369658'
const BOARD_LINK = 'https://boards.greenhouse.io/monzo'
const BOARD = 'https://job-boards.greenhouse.io/monzo'
const FEED = 'https://boards-api.greenhouse.io/v1/boards/monzo/jobs?content=true'
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const requireCurrent = (condition, message, details) => {
  if (!condition) throw Object.assign(new Error(`Monzo current Careers: ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false, ...details,
  })
}
const canonicals = doc => doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)

function publisher(html) {
  const raw = readNativeDocument(html), doc = readVisibleNativeDocument(html, { strict: true })
  const sections = doc.nodes(node => node.tag === 'section' && node.attrs.id === 'jobs')
  const links = doc.nodes(node => node.tag === 'a' && node.attrs['aria-label'] === 'External link to Monzo greenhouse job board')
  const offices = doc.nodes(node => node.tag === 'p' && /^Now there are Monzo offices in London, Cardiff, Dublin and Barcelona [–—-]/u.test(doc.text(node)))
  requireCurrent(isDeepStrictEqual(activeHead(html).titles, ['Careers at Monzo'])
    && isDeepStrictEqual(canonicals(raw), ['https://monzo.com/careers']) && !raw.nodes(node => node.tag === 'base').length
    && sections.length === 1 && doc.text(sections[0]).includes('Open Positions View all our current positions')
    && links.length === 1 && links[0].attrs.href === BOARD_LINK && offices.length === 1,
  'the registered employer, office statement or public board declaration changed')
  return { link: links[0].attrs.href, offices: doc.text(offices[0]) }
}

function hostedBoard(html) {
  const raw = readNativeDocument(html), doc = readVisibleNativeDocument(html, { strict: true })
  requireCurrent(isDeepStrictEqual(activeHead(html).titles, ['Jobs at Monzo'])
    && canonicals(raw).length === 1 && [BOARD, BOARD.replace(/^https:/, 'http:')].includes(canonicals(raw)[0])
    && !raw.nodes(node => node.tag === 'base').length
    && isDeepStrictEqual(doc.nodes(node => node.tag === 'h1').map(doc.text), ['Current openings at Monzo']),
  'the resolved Greenhouse board identity changed')
  const totals = doc.nodes(node => node.attrs['data-testid'] === 'job-count-header').map(doc.text)
  const match = /^(\d+) jobs?$/.exec(totals[0] ?? '')
  requireCurrent(totals.length === 1 && match && Number.isSafeInteger(Number(match[1])), 'the hosted job count changed format')
  const total = Number(match[1])
  const ids = doc.nodes(node => node.tag === 'a' && node.attrs.href?.startsWith(`${BOARD}/jobs/`))
    .map(node => node.attrs.href.slice(BOARD.length + 6)).sort()
  requireCurrent(ids.every(id => /^[1-9]\d*$/.test(id)) && ids.length === new Set(ids).size && ids.length <= total,
    'the hosted first page contains incomplete or repeated posting identities')
  if (ids.length < total) {
    const navigation = doc.nodes(node => node.tag === 'nav' && node.attrs['aria-label'] === 'Pagination')
    requireCurrent(ids.length > 0 && navigation.length === 1
      && raw.nodes(node => node.tag === 'button' && node.attrs['aria-current'] === 'true' && doc.text(node) === '1', navigation[0]).length === 1
      && raw.nodes(node => node.tag === 'button' && node.attrs['aria-label'] === 'Next page'
        && node.attrs['aria-disabled'] === 'false', navigation[0]).length === 1, 'the hosted first-page pagination could not be qualified')
  }
  return { total, ids }
}

function nativePayload(html, hosted) {
  let payload
  try { payload = JSON.parse(html) } catch { requireCurrent(false, 'the native listing is not valid JSON') }
  const records = payload?.jobs
  requireCurrent(!publicAtsInventoryError(payload) && Array.isArray(records) && payload.meta?.total === records.length
    && records.length === hosted.total && payload.hasMore !== true
    && ['next', 'nextPage', 'nextCursor'].every(name => payload[name] == null && payload.meta[name] == null),
  'the native listing and hosted job totals do not reconcile')
  requireCurrent(records.every(row => Number.isSafeInteger(row?.id) && row.id > 0 && row.company_name === 'Monzo'
    && (isGreenhouseProspectPost(row) || Number.isSafeInteger(row.internal_job_id) && row.internal_job_id > 0)
    && clean(row.title) && clean(row.location?.name) && typeof row.content === 'string'
    && row.absolute_url === `${BOARD}/jobs/${row.id}` && Array.isArray(row.offices) && row.offices.every(office =>
      Number.isSafeInteger(office?.id) && clean(office.name) && (office.location == null || typeof office.location === 'string'))),
  'a native posting or office identity is incomplete')
  const ids = new Set(records.map(row => String(row.id)))
  requireCurrent(ids.size === records.length && hosted.ids.every(id => ids.has(id)), 'the hosted posting identities changed')
  return { ...payload, jobs: records.toSorted((left, right) => left.id - right.id) }
}

export async function runCurrentMonzo({ signal: caller, sourceTimeoutMs = 90000, fetchImpl = globalThis.fetch } = {}) {
  caller?.throwIfAborted()
  requireCurrent(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'invalid source deadline')
  const signal = AbortSignal.any([...(caller ? [caller] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const permitted = new Set([CAREERS]), receipts = []
  const transport = createHTMLTransport({ validateURL: url => requireCurrent(permitted.has(url), 'read outside the current declared board'),
    expectedContentType: url => url === FEED ? 'application/json' : 'text/html' }, {
    signal, fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, { ...init, cache: 'no-store' })
      receipts.push({ url, status: response.status, finalUrl: response.url, location: response.headers.get('location'),
        retryAfter: response.headers.get('retry-after'), bodyComplete: false })
      if (url === BOARD_LINK && response.url === url && response.status === 301 && !isHttpAccessChallenge(response)) {
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        const headers = new Headers(response.headers)
        headers.delete('content-length')
        return { status: response.status, url: response.url, headers, body: null }
      }
      await requireNativeHttpResponse(response, url, { context: 'Monzo current publisher', signal: init.signal, callerSignal: caller ?? null })
      return response
    },
  })
  let lastStarted = 0
  async function read(url) {
    const wait = 500 - (Date.now() - lastStarted)
    if (wait > 0) await delay(wait, undefined, { signal })
    lastStarted = Date.now()
    const packet = await transport(url)
    if (packet.status === 301) return packet
    const expected = url === FEED ? 'application/json' : 'text/html'
    requireCurrent(packet.body.length && packet.headers['content-type']?.split(';')[0].trim().toLowerCase() === expected,
      'a public response format changed')
    const html = new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
    if (expected === 'text/html') requireCurrent(!activeHead(html).titles.some(title =>
      /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title)),
    'the public source returned an access challenge', { httpStatus: packet.status, requestUrl: url, accessChallenge: true,
      failureKind: 'blocked_or_access_denied' })
    Object.assign(receipts.at(-1), { bodyComplete: true, bytes: packet.body.length, sha256: createHash('sha256').update(packet.body).digest('hex') })
    return { ...packet, html }
  }
  async function snapshot() {
    const declaration = publisher((await read(CAREERS)).html)
    permitted.add(declaration.link)
    const redirect = await read(declaration.link)
    requireCurrent(redirect.status === 301 && redirect.headers.location === BOARD, 'the declared Greenhouse redirect changed',
      { httpStatus: redirect.status, requestUrl: declaration.link })
    permitted.add(BOARD)
    const hosted = hostedBoard((await read(BOARD)).html)
    permitted.add(FEED)
    const feed = nativePayload((await read(FEED)).html, hosted)
    const roles = new Set(feed.jobs.map(row => row.absolute_url)), requested = []
    const scope = await qualifyMonzoWorksites(feed.jobs, async url => {
      requireCurrent(roles.has(url) && requested.length < 12, 'current role proof is outside the bounded native roster')
      permitted.add(url)
      requested.push(url)
      return (await read(url)).html
    })
    return { declaration, hosted, feed, scope, requested }
  }
  try {
    const opening = await snapshot(), closing = await snapshot()
    requireCurrent(isDeepStrictEqual(opening, closing), 'the publisher, native roster or worksite evidence changed during verification')
    const jobs = await createPublishingGapAtsScraper({ source: SOURCE, companyName: 'Monzo', companyDomain: 'monzo.com',
      companyCareerPage: CAREERS, atsPlatform: 'greenhouse', boardToken: 'monzo' }).run({ signal, async fetchJson(url) {
      requireCurrent(url === FEED, 'mapping requested a different Greenhouse board')
      return { ...closing.feed, jobs: closing.scope.mapped }
    } })
    const evidence = readInventoryEvidence(jobs), recordCount = closing.feed.jobs.length
    const vacancies = closing.feed.jobs.filter(row => !isGreenhouseProspectPost(row)).length
    const nativeById = new Map(closing.feed.jobs.map(row => [String(row.id), row]))
    for (const job of jobs) Object.assign(job, { nativeSourceRecord: structuredClone(nativeById.get(String(job.jobId))),
      sourceScopeComplete: false, sourceCompanyWideScopeComplete: false, lifecycleCleanupAllowed: false })
    const audit = { source: SOURCE, recordKind: vacancies === recordCount ? 'vacancy-rows' : 'mixed',
      observedRecordCount: recordCount, observedVacancyCount: vacancies, companyIndiaTotal: null, companyGlobalTotal: null,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false, receipts, firstHostedPageCount: closing.hosted.ids.length,
      verifiedBoardTotal: recordCount, nativeRecords: closing.feed.jobs, nativePayload: closing.feed, officeProofs: closing.scope.officeProofs,
      worksiteProofs: closing.scope.worksiteProofs, hostedWorksiteReads: closing.requested }
    attachSourceObservationEvidence(jobs, audit)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return attachInventoryEvidence(jobs, { ...evidence, pagesFetched: receipts.length, lifecycleCleanupAllowed: false,
      status: evidence.listingComplete ? evidence.status : 'coverage-gap', indiaFacetCount: evidence.listingComplete ? evidence.indiaFacetCount : null,
      reason: evidence.listingComplete ? 'current-monzo-native-board-and-publisher-owned-worksites-reconciled' : evidence.reason })
  } catch (error) {
    if (!caller?.aborted && error && typeof error === 'object' && Object.isExtensible(error)) error.nativeCollectionEvidence = { source: SOURCE, receipts }
    throw error
  }
}
