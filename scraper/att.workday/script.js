import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {INDIA_URL, CLIENT_URL, CORE_URL, inspectAttSearch, inspectAttClients, attListingUrl, parseAttPage, parseAttDetail} from './nativeContract.js'
import {getAttNative} from './nativeHttp.js'

export const SOURCE = 'att'
export const COMPANY = 'AT&T'
export const CAREERS_URL = INDIA_URL
const need = (condition, message) => { if (!condition) throw Error('AT&T native: ' + message) }
const businessModel = job => JSON.stringify(job, (key, value) => key === 'scrapedAt' ? undefined
  : value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right))) : value)

export async function run(options = {}) {
  const now = new Date(options.now ?? Date.now())
  need(Number.isFinite(+now), 'Invalid observation clock')
  const timeoutMs = options.timeoutMs ?? 20000
  const sourceTimeoutMs = options.sourceTimeoutMs ?? 180000
  need(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 20000 && Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 300000, 'Invalid bounded source/request timeout')
  const cap = (value, label) => {
    need(value === undefined || Number.isSafeInteger(value) && value >= 1, 'Invalid ' + label + ' cap')
    return value ?? Infinity
  }
  const maxJobs = cap(options.maxJobs, 'job')
  const maxPages = cap(options.maxPages, 'page')
  const controller = new AbortController()
  const signal = options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal
  const timer = setTimeout(() => controller.abort(Error('AT&T native: Source deadline exceeded')), sourceTimeoutMs)
  const abort = () => { if (signal.aborted) throw signal.reason }
  async function get(url) {
    abort()
    if (!options.fetch) return (await getAttNative(url, {timeoutMs, signal, requestImpl: options.requestImpl})).body
    // Replay replaces only the external HTTP boundary. Identity, pagination,
    // full descriptions, original dates and final reconciliation remain real.
    const requestController = new AbortController()
    const requestSignal = AbortSignal.any([signal, requestController.signal])
    const timeout = setTimeout(() => requestController.abort(Error('AT&T native: Request timeout')), timeoutMs)
    let listener
    const operation = Promise.resolve().then(async () => {
      abort()
      const response = await options.fetch(url, {method: 'GET', redirect: 'manual', signal: requestSignal, headers: {Accept: 'text/html,application/javascript,application/json', 'User-Agent': 'Mozilla/5.0'}})
      abort()
      if (response?.status !== 200 || response.url !== url) {
        const denied = [202, 401, 403, 429, 451].includes(response?.status)
        const failure = Object.assign(Error('AT&T native: Native HTTP status/redirect unavailable: ' + response?.status), {
          status: response?.status, requestUrl: url, abortRetries: true,
          failureKind: denied ? 'blocked_or_access_denied' : 'upstream_unavailable',
          ...(denied ? {softFailure: true, upstreamOutage: false} : {}),
        })
        try { await response?.body?.cancel() } catch {}
        throw failure
      }
      const body = await response.text()
      abort()
      need(typeof body === 'string' && body.trim() && Buffer.byteLength(body) <= 2097152, 'Native HTTP body missing or oversized')
      return body
    })
    try {
      return await Promise.race([operation, new Promise((_, reject) => {
        listener = () => reject(requestSignal.reason)
        requestSignal.addEventListener('abort', listener, {once: true})
        if (requestSignal.aborted) listener()
      })])
    } finally {
      clearTimeout(timeout)
      if (listener) requestSignal.removeEventListener('abort', listener)
    }
  }
  try {
    const first = inspectAttSearch(await get(INDIA_URL))
    need(first.total <= maxJobs && first.pages <= maxPages, 'Requested cap/limit would truncate the native country inventory')
    inspectAttClients(await get(CLIENT_URL), await get(CORE_URL))
    const snapshots = [{url: INDIA_URL, ...first}]
    const rows = [...first.rows]
    for (let page = 2; page <= first.pages; page++) {
      const url = attListingUrl(page, first.total)
      const parsed = parseAttPage(await get(url), {page, total: first.total})
      snapshots.push({url, ...parsed})
      rows.push(...parsed.rows)
    }
    need(rows.length === first.total && new Set(rows.map(row => row.id)).size === rows.length, 'Native all-page count/ID reconciliation failed')
    const jobs = [], unavailableRoles = []
    for (const row of rows) {
      const body = await get(row.url)
      try { jobs.push(parseAttDetail(body, row, {now: now.toISOString()})) }
      catch (failure) {
        if (failure.code !== 'ATT_NATIVE_ROLE_UNAVAILABLE' || failure.nativeJobId !== row.id) throw failure
        unavailableRoles.push({id: row.id, reason: failure.unavailableReason})
      }
    }
    need(new Set(jobs.map(job => job.jobId)).size === jobs.length, 'Native duplicate cross-page requisitions')
    // Reconcile full qualified role models before the final country census.
    // An unchanged list alone cannot establish that the fetched criteria,
    // workplace, publication metadata or application destination stayed stable.
    const rowsById = new Map(rows.map(row => [row.id, row]))
    for (const job of jobs) {
      const row = rowsById.get(job.nativeJobId)
      let closing
      try { closing = parseAttDetail(await get(row.url), row, {now: now.toISOString()}) }
      catch (failure) {
        if (failure.code !== 'ATT_NATIVE_ROLE_UNAVAILABLE') throw failure
        throw Error('AT&T native: Native closing detail became unavailable: ' + row.id)
      }
      need(businessModel(job) === businessModel(closing), 'Native closing full detail changed: ' + row.id)
    }
    for (const snapshot of snapshots) {
      const body = await get(snapshot.url)
      const final = snapshot.page === 1 ? inspectAttSearch(body) : parseAttPage(body, {page: snapshot.page, total: first.total})
      need(final.total === first.total && JSON.stringify(final.rows) === JSON.stringify(snapshot.rows), 'Native closing inventory identity/count drift')
    }
    abort()
    const declaredBoardComplete = unavailableRoles.length === 0
    for (const job of jobs) {
      job.sourceObservedIndiaJobCount = rows.length
      job.sourceGlobalJobCount = null
      job.sourceNativeFacet = 'India country 1269750'
      job.sourceDeclaredBoardScopeComplete = declaredBoardComplete
      job.sourceListingComplete = declaredBoardComplete
      job.sourceScopeComplete = declaredBoardComplete
      job.lifecycleCleanupAllowed = declaredBoardComplete
      job.sourceCleanupEvidence = 'complete-current-configured-India-inventory'
    }
    const audit = { source: SOURCE,
      observedListingCount: rows.length, observedIndiaListingCount: rows.length, nonIndiaListingCount: 0,
      candidateDetails: rows.length, extractedDetailJobs: jobs.length, jobs: jobs.map(job => ({id: job.jobId})), exclusions: [],
      failures: unavailableRoles.map(role => ({stage: 'native-detail', nativeJobId: role.id, reason: role.reason})),
      listingPaginationComplete: true, closingInventoryMatches: true, closingDetailsMatch: true,
      publicInventoryComplete: declaredBoardComplete, sourceScopeComplete: declaredBoardComplete, lifecycleCleanupAllowed: declaredBoardComplete,
      declaredBoardScopeComplete: declaredBoardComplete, companyGlobalTotal: null, companyIndiaTotal: null,
      configuredScope: 'Current declared AT&T India country board 1269750',
      exactExpiryDatesQualified: jobs.every(job => job.sourceClosingDateIsExact),
      cleanupEvidence: 'all-country-pages-and-full-qualified-details-before-final-country-census' }
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {value: audit, configurable: true})
    if (jobs.length) jobs[0].nativeCollectionEvidence = audit
    return attachInventoryEvidence(jobs, {
      status: declaredBoardComplete ? 'complete-inventory' : 'coverage-gap', surface: INDIA_URL, firstParty: true,
      listingComplete: declaredBoardComplete, lifecycleCleanupAllowed: declaredBoardComplete, pagesFetched: first.pages * 2,
      reportedTotal: first.total, indiaFacetCount: unavailableRoles.length ? null : first.total, verifiedAt: now.toISOString(),
      reason: 'current-declared-India-country-board; all-full-native-role-models-and-final-all-page-country-census-reconciled; configured-India-source-scope; original-native-publication-and-unqualified-raw-expiry-retained-without-inventing-closing-timestamps'
        + (unavailableRoles.length ? '; unqualified-native-details:' + unavailableRoles.map(role => role.id + ':' + role.reason).join(',') : ''),
    })
  } catch (failure) {
    if (!controller.signal.aborted) controller.abort(failure)
    throw failure
  } finally { clearTimeout(timer) }
}
