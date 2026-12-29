import { setTimeout as delay } from 'node:timers/promises'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREER_PAGE_URL, FRAME_URL, CLIENT_URL, PROXY_URL, check, sha256, canonical, frameContract,
  jobURL, UUID, currentNativeCriteriaRecord, publicCorporateAuthority, publicCorporateRecord, publicCorporateRole } from './nativeContract.js'

const bounded = (operation, signal) => new Promise((resolve, reject) => {
  const abort = () => { cleanup(); reject(signal.reason) }
  const cleanup = () => signal.removeEventListener('abort', abort)
  if (signal.aborted) return abort()
  signal.addEventListener('abort', abort, { once: true })
  Promise.resolve().then(operation).then(value => { cleanup(); resolve(value) }, error => { cleanup(); reject(error) })
})
const dispose = operation => {
  try { Promise.resolve(operation()).catch(() => {}) } catch { /* disposal must not delay or replace the observed result */ }
}

function readListing(body) {
  const value = JSON.parse(body)
  check(value && Array.isArray(value.Result) && value.Result.length <= 1000, 'public corporate listing unavailable or unbounded')
  const reasons = [], holds = [], records = [], seen = new Set(), duplicates = new Set()
  const total = Number.isSafeInteger(value.Total) && value.Total >= 0 ? value.Total : null
  if (total !== value.Result.length) reasons.push('corporate-total-not-reconciled')
  if (Object.keys(value).some(key => !['Total', 'Result', 'JobsPromotedSinceLastVisit'].includes(key))) reasons.push('unknown-corporate-continuation-or-metadata')
  if (value.JobsPromotedSinceLastVisit != null && (!Number.isSafeInteger(value.JobsPromotedSinceLastVisit) || value.JobsPromotedSinceLastVisit < 0)) reasons.push('invalid-native-promotion-count')
  for (const row of value.Result) {
    if (!row || !UUID.test(row.JobId) || typeof row.JobTitle !== 'string' || !row.JobTitle.trim() || row.ApplyUrl !== jobURL(row.JobId)) {
      holds.push({ reason: 'invalid-advertised-public-role-identity', corporateFeedRecord: currentNativeCriteriaRecord(row) })
      continue
    }
    if (seen.has(row.JobId)) duplicates.add(row.JobId)
    seen.add(row.JobId); records.push(row)
  }
  for (const row of records.filter(row => duplicates.has(row.JobId))) holds.push({ jobId: row.JobId, reason: 'duplicate-advertised-role-identity', corporateFeedRecord: currentNativeCriteriaRecord(row) })
  return { total, rawCount: value.Result.length, records: records.filter(row => !duplicates.has(row.JobId)), reasons, holds }
}

export async function runPublicByteridge(options = {}) {
  const now = typeof options.now === 'function' ? options.now() : options.now || new Date().toISOString()
  const interval = options.requestIntervalMs ?? 1100, timeoutMs = options.timeoutMs ?? 150000, maxJobs = options.maxJobs ?? Infinity
  check(Number.isFinite(+new Date(now)), 'invalid verification time')
  check(Number.isInteger(interval) && interval >= 0 && (interval >= 1100 || options.fetchImpl || options.fetchPage || options.fetchText), 'invalid public request pacing')
  check(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 300000, 'invalid bounded source deadline')
  check(maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0, 'invalid caller cap')
  options.signal?.throwIfAborted()
  if (!maxJobs) return attachInventoryEvidence([], { status: 'coverage-gap', surface: PROXY_URL, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 0, verifiedAt: now, reason: 'caller-cap-zero-no-public-reads' })
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(Error('Byteridge bounded source deadline exceeded')), timeoutMs)
  const signal = options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal
  const allowed = new Set([CAREER_PAGE_URL, FRAME_URL, CLIENT_URL, PROXY_URL]), retainedResponses = []
  let lastRequest = -Infinity
  const get = async url => {
    signal.throwIfAborted(); check(allowed.has(url), 'request lacks current public declaration')
    for (;;) {
      // A one-millisecond margin also preserves the configured interval at a
      // downstream observer using whole-millisecond wall-clock timestamps.
      const remaining = (interval ? interval + 1 : 0) - (performance.now() - lastRequest)
      if (remaining <= 0) break
      await delay(Math.ceil(remaining), undefined, { signal })
    }
    signal.throwIfAborted()
    const method = url === PROXY_URL ? 'POST' : 'GET'
    const init = { method, redirect: 'manual', signal, headers: { Accept: url === PROXY_URL ? 'application/json, text/plain, */*' : url === CLIENT_URL ? 'application/javascript,text/javascript' : 'text/html,application/xhtml+xml' },
      ...(method === 'POST' ? { body: '{}' } : {}) }
    if (method === 'POST') Object.assign(init.headers, { 'Content-Type': 'application/json;charset=UTF-8', Origin: 'https://byteridge.com', Referer: FRAME_URL })
    let body, status = 200, responseURL = url, contentType = null, receipt
    if (options.fetchText && !options.fetchImpl && !options.fetchPage) body = await bounded(() => { lastRequest = performance.now(); return options.fetchText(url, init) }, signal)
    else {
      const fetcher = options.fetchImpl || options.fetchPage || globalThis.fetch
      const response = await bounded(() => { lastRequest = performance.now(); return fetcher(url, init) }, signal)
      status = response.status; responseURL = response.url || response.finalUrl; contentType = response.headers?.get?.('content-type') || response.contentType
      receipt = { url, method, status, responseURL, contentType, bodyRead: false, observedAt: new Date().toISOString() }
      retainedResponses.push(receipt)
      try {
        if (status !== 200) throw Object.assign(Error(`Byteridge public HTTP ${status}; stopped without retry`), {
          softFailure: true, abortRetries: true, upstreamOutage: true, status,
          failureKind: [401, 403, 429].includes(status) ? 'blocked_or_access_denied' : 'network_or_timeout',
          nativeReadFailure: { ...receipt },
        })
        check(responseURL === url, 'public response redirect changed')
        check(!contentType || (url === PROXY_URL ? /(?:application|text)\/[^;]*json/i : url === CLIENT_URL ? /(?:application|text)\/(?:x-)?(?:java|ecma)script/i : /text\/html/i).test(contentType), 'public response MIME changed')
      } catch (error) {
        dispose(() => response.body?.cancel())
        error.nativeReadFailure ??= { ...receipt }
        throw error
      }
      body = await bounded(async () => {
        if (typeof response.body === 'string') return response.body
        if (typeof response.html === 'string') return response.html
        if (response.body?.getReader) {
          const reader = response.body.getReader(), chunks = []; let bytes = 0
          try {
            for (;;) {
              const part = await bounded(() => reader.read(), signal)
              if (part.done) break
              bytes += part.value.byteLength; check(bytes <= 5 * 1024 * 1024, 'oversized public entity')
              chunks.push(Buffer.from(part.value))
            }
          } finally { dispose(() => reader.cancel()); try { reader.releaseLock() } catch { /* a canceled read may still be settling */ } }
          return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))
        }
        return response.text()
      }, signal)
    }
    check(typeof body === 'string' && Buffer.byteLength(body) <= 5 * 1024 * 1024, 'invalid or oversized public entity')
    if (!receipt) { receipt = { url, method, status, responseURL, contentType, observedAt: new Date().toISOString() }; retainedResponses.push(receipt) }
    Object.assign(receipt, { bodyRead: true, bodyBytes: Buffer.byteLength(body), bodySHA256: sha256(body) })
    return body
  }
  const authority = async () => {
    const corporate = publicCorporateAuthority(await get(CAREER_PAGE_URL))
    const frame = await get(FRAME_URL), client = await get(CLIENT_URL)
    return { corporate, binding: frameContract(frame, client) }
  }
  const listing = async () => {
    const result = readListing(await get(PROXY_URL))
    for (const row of result.records) allowed.add(row.ApplyUrl)
    return result
  }
  const details = async list => {
    const roles = new Map(), holds = [...list.holds]
    for (const row of list.records) {
      const html = await get(row.ApplyUrl)
      try { roles.set(row.JobId, publicCorporateRole(html, row, now)) }
      catch (error) {
        if (error.code !== 'BYTERIDGE_NATIVE_CONTRACT' && !(error instanceof SyntaxError)) throw error
        holds.push({ jobId: row.JobId, title: row.JobTitle, reason: error.message,
          corporateFeedRecord: currentNativeCriteriaRecord(row), nativePublicRoleHTML: html })
      }
    }
    return { roles, holds }
  }
  try {
    const openingAuthority = await authority(), opening = await listing(), openingDetails = await details(opening)
    const closing = await listing(), closingDetails = await details(closing)
    const finalAuthority = await authority(), final = await listing()
    const reasons = [...opening.reasons, ...closing.reasons, ...final.reasons]
    const holds = [...openingDetails.holds, ...closingDetails.holds, ...final.holds]
    const membership = list => list.records.map(row => row.JobId).sort()
    if (canonical(membership(opening)) !== canonical(membership(closing)) || canonical(membership(opening)) !== canonical(membership(final))) reasons.push('advertised-inventory-changed-during-closing')
    if (canonical(openingAuthority) !== canonical(finalAuthority)) reasons.push('corporate-delegation-changed-during-closing')
    const finalRows = new Map(final.records.map(row => [row.JobId, row])), finalModels = new Map(), jobs = []
    for (const row of final.records) {
      try { finalModels.set(row.JobId, publicCorporateRecord(row)) }
      catch (error) {
        if (error.code !== 'BYTERIDGE_NATIVE_CONTRACT' && !(error instanceof SyntaxError)) throw error
        holds.push({ jobId: row.JobId, title: row.JobTitle, reason: error.message,
          finalCorporateFeedRecord: currentNativeCriteriaRecord(row),
          openingNativeSourceRecord: openingDetails.roles.get(row.JobId)?.job.nativeSourceRecord,
          closingNativeSourceRecord: closingDetails.roles.get(row.JobId)?.job.nativeSourceRecord })
      }
    }
    let confirmedForeignRecords = 0
    for (const row of opening.records) {
      const left = openingDetails.roles.get(row.JobId), right = closingDetails.roles.get(row.JobId), last = finalRows.get(row.JobId)
      const finalRelevant = finalModels.get(row.JobId)
      if (!left || !right || !last || !finalRelevant) continue
      if (canonical(left.semantic) !== canonical(right.semantic) || canonical(left.semantic.record) !== canonical(finalRelevant)) {
        holds.push({ jobId: row.JobId, reason: 'native-role-criteria-changed-during-closing', opening: left.semantic, closing: right.semantic, finalCorporateFeedRecord: currentNativeCriteriaRecord(last) })
        continue
      }
      if (left.country !== 'India') { confirmedForeignRecords++; continue }
      jobs.push({ ...left.job, nativeRoleClosingReconciled: true, nativeSourceRecord: { ...left.job.nativeSourceRecord,
        closingCorporateFeedRecord: right.job.nativeSourceRecord.corporateFeedRecord,
        closingNativeJobPosting: right.job.nativeSourceRecord.nativeJobPosting,
        closingNativePublicRoleHTML: right.job.nativeSourceRecord.nativePublicRoleHTML,
        finalCorporateFeedRecord: currentNativeCriteriaRecord(last) } })
    }
    if (holds.length) reasons.push('unresolved-native-role-evidence')
    if (maxJobs < jobs.length) reasons.push('caller-cap-after-full-reconciliation')
    const complete = reasons.length === 0
    const evidence = { source: 'byteridge', surface: PROXY_URL, corporateURL: CAREER_PAGE_URL,
      nativeRecords: opening.rawCount, observedConfiguredRecords: opening.rawCount, reportedTotal: opening.total,
      confirmedIndiaRecords: jobs.length, confirmedForeignRecords, heldNativeRecords: holds,
      configuredPublicInventoryComplete: complete, companyWideScopeComplete: false, companyWideTotal: null,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false, closingReconciled: true,
      finalConfiguredCensus: { total: final.total, ids: membership(final) }, reasons: [...new Set(reasons)],
      retainedResponses, verifiedAt: now, criteriaAuthority: 'current-corporate-full-description-and-reciprocal-native-JobPosting',
      browserRenderingVerified: false, applicationSubmitted: false, candidateActionsTaken: false }
    const result = jobs.slice(0, maxJobs).map(job => ({ ...job, sourceListingComplete: complete, sourceScopeComplete: false,
      lifecycleCleanupAllowed: false, sourceObservedGlobalJobCount: null, sourceObservedIndiaJobCount: complete ? jobs.length : null,
      nativeCollectionEvidence: evidence }))
    Object.defineProperty(result, 'nativeInventoryEvidence', { value: evidence })
    Object.defineProperty(result, Symbol.for('jobverify.verified-recruitment-observations'), { value: evidence })
    signal.throwIfAborted()
    return attachInventoryEvidence(result, { status: complete && !opening.rawCount ? 'verified-empty' : complete ? 'complete-inventory' : 'coverage-gap',
      surface: PROXY_URL, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
      pagesFetched: retainedResponses.length, reportedTotal: opening.total, indiaFacetCount: complete ? jobs.length : null,
      verifiedAt: now, reason: complete ? 'configured-public-careers-feed-and-every-native-role-reconciled;company-wide-total-unknown;cleanup-forbidden' : [...new Set(reasons)].join(';') })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (/timed? out|timeout|fetch failed|connect|socket|econn|enotfound|eai_again|tls|deadline/i.test(String(error?.message))) Object.assign(error, { softFailure: true, upstreamOutage: true, abortRetries: true, failureKind: 'network_or_timeout' })
    error.nativeRetainedResponses = retainedResponses
    throw error
  } finally { clearTimeout(timer) }
}
