import { isDeepStrictEqual } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { HOME, need, discoverCurrentAuthority, nativeRecordURL, searchURL, publicJSONHeaders } from './currentAuthority20261220.js'
import { listingPage, listingRow, indiaFacet, nativeDetail } from './currentModel20261220.js'

// The existing transport's per-origin wall-clock wait is not a global dispatch
// boundary. Keep one monotonic queue across the currently declared origins.
export function createPearsonPacedFetch(fetchImpl, { intervalMs = 1100,
  now = () => performance.now(), wait = (ms, signal) => delay(ms, undefined, { signal }) } = {}) {
  need(typeof fetchImpl === 'function' && Number.isSafeInteger(intervalMs) && intervalMs >= 0
    && typeof now === 'function' && typeof wait === 'function', 'invalid source pacing controls')
  let nextDispatch = -Infinity, queue = Promise.resolve()
  return (input, init = {}) => {
    const dispatch = async () => {
      init.signal?.throwIfAborted()
      for (;;) {
        const remaining = nextDispatch - now()
        if (remaining <= 0) break
        await wait(Math.ceil(remaining), init.signal)
        init.signal?.throwIfAborted()
      }
      init.signal?.throwIfAborted()
      let pending
      try { pending = fetchImpl(input, init) }
      finally { nextDispatch = now() + intervalMs }
      return pending
    }
    const pending = queue.then(dispatch)
    queue = pending.catch(() => {})
    return pending
  }
}

// Each source keeps its existing registration and labels. Both publish the same
// currently declared Pearson native collection; no company total is inferred.
export async function runCurrentPearson(source, options = {}) {
  const started = performance.now(), captured = {}
  // Each cohort permits 3 shells + 5 discovery modules + 1 global listing +
  // 8 India pages + 2 detail-authority reads + 80 records = 99 dispatches.
  // Two cohorts need at most 197 * 1100 = 216700 ms of spacing, with 53300 ms
  // of finite aggregate overhead inside the 270000-ms overall ceiling.
  let timeoutMs = 270000, sourceSignal, transport
  const check = () => {
    captured.signal?.throwIfAborted()
    sourceSignal?.throwIfAborted()
    need(performance.now() - started < timeoutMs, 'source deadline exceeded')
  }
  for (const key of ['signal', 'sourceTimeoutMs', 'fetchImpl', 'requestIntervalMs', 'maxPages', 'maxDetails', 'now']) {
    check(); captured[key] = options[key]; check()
  }
  need(['pearson', 'pearsonplc'].includes(source), 'unknown source registration')
  need(captured.now === undefined, 'publication requires the actual observation clock')
  timeoutMs = captured.sourceTimeoutMs ?? timeoutMs
  need(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 270000, 'invalid source deadline')
  check()
  const maxPages = captured.maxPages ?? 8, maxDetails = captured.maxDetails ?? 80
  need(Number.isSafeInteger(maxPages) && maxPages > 0 && maxPages <= 8
    && Number.isSafeInteger(maxDetails) && maxDetails > 0 && maxDetails <= 80, 'invalid bounded native page/detail limits')
  const fetchImpl = captured.fetchImpl ?? globalThis.fetch, requestIntervalMs = captured.requestIntervalMs ?? 1100
  need(Number.isSafeInteger(requestIntervalMs) && requestIntervalMs >= (fetchImpl === globalThis.fetch ? 1100 : 0),
    'invalid source pacing interval')
  const pacedFetch = createPearsonPacedFetch(fetchImpl, { intervalMs: requestIntervalMs })
  check()
  const sourceController = new AbortController(), sourceTimer = setTimeout(
    () => sourceController.abort(Error(source + ' source deadline exceeded')),
    Math.max(1, Math.floor(timeoutMs - (performance.now() - started))),
  )
  sourceSignal = captured.signal ? AbortSignal.any([captured.signal, sourceController.signal]) : sourceController.signal
  const allowed = new Set()
  const audit = { source, configuredSurface: HOME, recordKind: 'vacancy-rows', observedRecordCount: 0, observedVacancyCount: 0,
    sourceListingComplete: false, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null,
    lifecycleCleanupAllowed: false, advertisedIndiaTotal: null, advertisedGlobalTotal: null,
    opening: { authority: {}, pages: [], details: [] }, closing: { authority: {}, pages: [], details: [] }, holds: [] }
  const io = { async read(url, kind, headers) {
    check(); allowed.add(url)
    const method = kind === 'json' ? 'fetchJson' : kind === 'js' ? 'fetchScript' : 'fetchText'
    const result = await transport[method](url, headers ? { headers } : undefined)
    check(); return result
  } }
  try {
    const observedAt = new Date().toISOString(), opening = await cohort(audit.opening), closing = await cohort(audit.closing)
    const sameInventory = opening.total === closing.total && isDeepStrictEqual(opening.rows, closing.rows)
    const complete = sameInventory && opening.complete && closing.complete
    audit.observedRecordCount = opening.rows.length; audit.observedVacancyCount = opening.rows.length
    audit.advertisedIndiaTotal = opening.total; audit.advertisedGlobalTotal = opening.globalTotal
    audit.sourceListingComplete = complete
    const jobs = []
    for (const [index, row] of opening.rows.entries()) {
      const first = audit.opening.details.find(detail => detail.index === index)
      const last = audit.closing.details.find(detail => detail.guid === row.guid)
      const reason = !sameInventory ? 'native listing changed across closing' : first?.qualificationError ?? last?.qualificationError
        ?? (!first?.model || !last?.model ? 'bounded native detail not read' : !isDeepStrictEqual(first.nativeRecord, last.nativeRecord) ? 'native full criteria/context changed across closing' : null)
      if (reason) {
        audit.holds.push({ index, guid: row.guid ?? null, reason, nativeListingRecord: row, opening: first ?? null, closing: last ?? null })
        continue
      }
      const model = first.model, record = model.native, company = source === 'pearson' ? 'Pearson' : 'Pearson plc'
      jobs.push({ source, company, companyName: company, jobId: record.guid, requisitionId: record.reqid,
        title: record.title_exact, jobTitle: record.title_exact, country: 'India', city: record.city_exact || null,
        location: record.location_exact, jobDescription: model.text, jobDescriptionHtml: model.html,
        postingDate: record.date_added, sourceUrl: model.url, jobUrl: model.url, applyUrl: record.link, link: record.link,
        nativeSourceRecord: record, nativeListingRecord: row, sourceNativeEmployerName: record.company_exact,
        sourceCountryVerified: true, sourceDetailComplete: true, sourceListingComplete: complete,
        sourceScopeComplete: false, lifecycleCleanupAllowed: false, scrapedAt: observedAt })
    }
    attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: HOME, firstParty: true, listingComplete: complete,
      lifecycleCleanupAllowed: false, pagesFetched: audit.opening.pages.length + audit.closing.pages.length,
      reportedTotal: opening.total, indiaFacetCount: opening.total, verifiedAt: observedAt,
      reason: 'Current declared India listing and full native criteria reconciled per role. Unread/ambiguous roles remain holds. Company totals are unknown and cleanup is disabled.' })
    attachSourceObservationEvidence(jobs, audit)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    check(); return jobs

    async function cohort(target) {
      check()
      // Preserve the shared reader's 180-second bound. The source controller
      // and paced-fetch queue remain global across the cohort handoff.
      transport?.close()
      transport = createBoundedPublicCareerTransport({ source,
        allowedURL: (url, method, body) => method === 'GET' && body == null && allowed.has(url),
        fetchImpl: pacedFetch, signal: sourceSignal,
        timeoutMs: Math.min(180000, Math.max(1, Math.floor(timeoutMs - (performance.now() - started)))),
        requestIntervalMs,
      })
      const authority = await discoverCurrentAuthority(io, target.authority)
      const initialURL = searchURL(0, false), initial = await io.read(initialURL, 'json', publicJSONHeaders)
      listingPage(initial, 0, null, authority.config, false); check()
      target.globalListing = { url: initialURL, nativeResponse: initial }
      const facet = indiaFacet(initial), rows = [], identities = new Set()
      let complete = false
      for (let page = 0; page < maxPages; page++) {
        const url = searchURL(page * 15), response = await io.read(url, 'json', publicJSONHeaders)
        target.pages.push({ url, nativeResponse: response })
        const additions = listingPage(response, page * 15, facet.value, authority.config)
        for (const row of additions) {
          need(!identities.has(row.guid), 'duplicate native continuation identity')
          identities.add(row.guid); rows.push(row)
        }
        check()
        if (!response.pagination.has_more_pages) { complete = rows.length === facet.value; break }
      }
      if (target === audit.opening) { audit.observedRecordCount = rows.length; audit.observedVacancyCount = rows.length }
      let establishedDetail = false
      for (const [index, row] of rows.entries()) {
        const packet = { index, guid: row.guid ?? null, nativeListingRecord: row }
        target.details.push(packet)
        try { listingRow(row, authority.config); check() }
        catch (error) { check(); packet.qualificationError = String(error.message); continue }
        if (index >= maxDetails) { packet.qualificationError = 'bounded native detail not read'; continue }
        if (!establishedDetail) { await authority.establishDetail(row); establishedDetail = true }
        const url = nativeRecordURL(row.guid), record = await io.read(url, 'json', { Accept: 'application/json' })
        packet.url = url; packet.nativeRecord = record
        try { packet.model = nativeDetail(record, row, authority.config, observedAt); check() }
        catch (error) { check(); packet.qualificationError = String(error.message) }
      }
      return { rows, total: facet.value, globalTotal: initial.pagination.total, complete }
    }
  } catch (error) {
    Object.assign(error, { nativeCollectionEvidence: audit, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
    throw error
  } finally { transport?.close(); clearTimeout(sourceTimer); sourceController.abort() }
}
