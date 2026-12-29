import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { LEGAL_EMPLOYER } from './native.js'
import { readCurrentLayout3Publisher, readCurrentLayout3PublisherProgram, readCurrentLayout3Declaration,
  readCurrentLayout3Board, readCurrentLayout3Detail } from './currentNativeLayout320261222.js'

// Standalone current-layout collector. Registration and the legacy API path are
// deliberately separate; this module neither imports an entrypoint nor persists.
const ENTRY = 'https://www.ultraviolette.com/careers'
const HEADERS = { Accept: 'text/html,application/json', 'User-Agent': 'Jobverify/1.0' }
const LIMITS = { timeoutMs: 15000, overallTimeoutMs: 60000, maxRequests: 10, maxDetailPairs: 1,
  maxResponseBytes: 4 * 1024 * 1024, maxTotalBytes: 16 * 1024 * 1024, requestIntervalMs: 1100 }
const incomplete = () => ({ sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  companyGlobalTotal: null, companyIndiaTotal: null, storeRuntimeQualified: false, browserRenderingQualified: false })
const fail = (code, message, failureKind) => Object.assign(Error('Ultraviolette current collector: ' + message),
  { code, abortRetries: true, ...(failureKind ? { failureKind } : {}) })
const parserFailure = message => fail('UV_CURRENT_CONTRACT', message, 'parser_or_contract_error')
const budgetCodes = new Set(['UV_CURRENT_REQUEST_LIMIT', 'UV_CURRENT_BODY_LIMIT'])
const cancel = value => { try { Promise.resolve(value?.cancel()).catch(() => {}) } catch { /* Best-effort disposal cannot extend a deadline. */ } }

function optionsFor(options) {
  const invalid = () => { throw fail('UV_CURRENT_OPTIONS', 'Invalid options or a raised acquisition ceiling') }
  if (!options || typeof options !== 'object' || Array.isArray(options)) invalid()
  const custom = options.fetchImpl !== undefined
  const value = { ...LIMITS, ...options, fetchImpl: custom ? options.fetchImpl : globalThis.fetch }
  if (typeof value.fetchImpl !== 'function' || (value.onAudit !== undefined && typeof value.onAudit !== 'function')
    || (value.now !== undefined && typeof value.now !== 'function')
    || (value.signal !== undefined && !(value.signal instanceof AbortSignal))) invalid()
  for (const name of Object.keys(LIMITS)) {
    const minimum = ['maxDetailPairs', 'requestIntervalMs'].includes(name) ? 0 : 1
    if (!Number.isSafeInteger(value[name]) || value[name] < minimum || value[name] > LIMITS[name]) invalid()
  }
  if (!custom && (value.requestIntervalMs !== LIMITS.requestIntervalMs || value.now !== undefined)) invalid()
  value.clock = () => {
    const at = value.now === undefined ? new Date() : value.now()
    const date = new Date(at)
    if (Number.isNaN(date.getTime())) invalid()
    return date.toISOString()
  }
  return value
}

// The monotonic check also catches synchronous work which delays timer delivery.
// Every race removes its listener; an ignored abort never extends either bound.
function deadline(milliseconds, code, parent, caller) {
  const controller = new AbortController(), expires = performance.now() + milliseconds
  const expired = () => fail(code, code === 'UV_CURRENT_READ_TIMEOUT' ? 'Read deadline exceeded' : 'Overall deadline exceeded')
  const abort = reason => { if (!controller.signal.aborted) controller.abort(reason) }
  const parentAbort = () => abort(parent.signal.reason)
  const callerAbort = () => abort(caller.reason)
  if (parent) parent.signal.addEventListener('abort', parentAbort, { once: true })
  if (caller) caller.addEventListener('abort', callerAbort, { once: true })
  const timer = setTimeout(() => abort(expired()), milliseconds)
  const check = () => {
    if (caller?.aborted) { abort(caller.reason); throw caller.reason }
    if (parent) { try { parent.check() } catch (error) { abort(error); throw error } }
    if (performance.now() >= expires) abort(expired())
    if (controller.signal.aborted) throw controller.signal.reason
  }
  const race = async task => {
    const pending = Promise.resolve(task)
    // A deadline can already be expired when a caller creates its pending read.
    // Observe that promise even when the pre-race monotonic check rejects.
    pending.catch(() => {})
    let onAbort
    try {
      check()
      const stopped = new Promise((resolve, reject) => {
        onAbort = () => reject(controller.signal.reason)
        controller.signal.addEventListener('abort', onAbort, { once: true })
      })
      const result = await Promise.race([pending, stopped])
      check()
      return result
    } finally { if (onAbort) controller.signal.removeEventListener('abort', onAbort) }
  }
  return { signal: controller.signal, check, race, abort,
    close() { clearTimeout(timer); parent?.signal.removeEventListener('abort', parentAbort); caller?.removeEventListener('abort', callerAbort) } }
}

function requestScope(options, audit, lifetime) {
  const allowed = new Set([ENTRY])
  let closed = false, terminalReason, lastDispatch = null
  const allow = url => {
    const parsed = new URL(url)
    if (parsed.href !== url || parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash) throw parserFailure('Invalid qualified request URL')
    allowed.add(url)
    return url
  }
  const pace = async () => {
    if (lastDispatch === null) return
    while (true) {
      const remaining = options.requestIntervalMs - (performance.now() - lastDispatch)
      if (remaining <= 0) return
      let timer
      try { await lifetime.race(new Promise(resolve => { timer = setTimeout(resolve, remaining) })) }
      finally { clearTimeout(timer) }
    }
  }
  async function get(url, kind) {
    lifetime.check()
    if (closed) throw terminalReason
    if (!allowed.has(url)) throw parserFailure('Request is not qualified by the current declaration chain')
    if (audit.requestsDispatched >= options.maxRequests) throw fail('UV_CURRENT_REQUEST_LIMIT', 'Physical request allowance exhausted')
    if (audit.retainedBodyBytes >= options.maxTotalBytes) throw fail('UV_CURRENT_BODY_LIMIT', 'Aggregate original-byte allowance exhausted')
    await pace()
    lifetime.check()
    const startedAt = options.clock()
    lifetime.check()
    const read = deadline(options.timeoutMs, 'UV_CURRENT_READ_TIMEOUT', lifetime)
    const receipt = { requestedUrl: url, responseUrl: null, status: null, redirected: null, headers: {},
      startedAt, completedAt: null, bodyComplete: false, bodyBytes: 0, bodySHA256: null, bodyBase64: '' }
    const chunks = []
    let active = true, response, reader, finalized = false, receiptClockError
    const finishReceipt = () => {
      if (finalized) return
      finalized = true
      const bytes = Buffer.concat(chunks, receipt.bodyBytes)
      receipt.bodySHA256 = createHash('sha256').update(bytes).digest('hex')
      receipt.bodyBase64 = bytes.toString('base64')
      try { receipt.completedAt = options.clock() } catch (error) { receiptClockError = error }
      chunks.length = 0
      return bytes
    }
    audit.responses.push(receipt)
    try {
      const pending = Promise.resolve().then(() => {
        read.check()
        audit.requestsDispatched++
        lastDispatch = performance.now()
        return options.fetchImpl(url, { method: 'GET', redirect: 'manual', credentials: 'omit', headers: { ...HEADERS }, signal: read.signal })
      }).then(value => {
        try {
          read.check()
          if (!active) throw read.signal.reason || fail('UV_CURRENT_CLOSED', 'Read is closed')
        } catch (error) { cancel(value?.body); throw error }
        return value
      })
      response = await read.race(pending)
      if (!response || typeof response.headers?.get !== 'function'
        || (response.body !== null && typeof response.body?.getReader !== 'function')) throw fail('UV_CURRENT_RESPONSE', 'Original Response stream required')
      receipt.responseUrl = response.url
      receipt.status = response.status
      receipt.redirected = response.redirected
      // Record the response metadata needed for acquisition validation; never
      // propagate Set-Cookie or authentication response headers into job data.
      for (const name of ['content-type', 'content-length', 'location', 'cf-mitigated', 'retry-after']) {
        const value = response.headers.get(name)
        if (value !== null) receipt.headers[name] = value
      }
      const bodyLimit = Math.min(options.maxResponseBytes, ['publisher', 'chunk'].includes(kind) ? 512 * 1024 : LIMITS.maxResponseBytes)
      reader = response.body?.getReader()
      if (reader) while (true) {
        const part = await read.race(reader.read())
        if (part.done) { receipt.bodyComplete = true; break }
        if (!(part.value instanceof Uint8Array)) throw fail('UV_CURRENT_RESPONSE', 'Non-byte Response stream')
        const available = Math.min(bodyLimit - receipt.bodyBytes, options.maxTotalBytes - audit.retainedBodyBytes)
        const accepted = Math.min(part.value.byteLength, available)
        if (accepted) {
          chunks.push(Buffer.from(part.value.subarray(0, accepted)))
          receipt.bodyBytes += accepted
          audit.retainedBodyBytes += accepted
        }
        if (accepted < part.value.byteLength) throw fail('UV_CURRENT_BODY_LIMIT', 'Original response byte allowance exhausted')
      }
      else receipt.bodyComplete = true
      const bytes = finishReceipt()
      if (receiptClockError) throw receiptClockError
      read.check()
      // A complete terminal response is retained before any transport assertion.
      if (receipt.status !== 200) throw Object.assign(fail('UV_CURRENT_HTTP_STATUS', 'HTTP ' + receipt.status),
        { status: receipt.status, httpStatus: receipt.status })
      if (receipt.responseUrl !== url || receipt.redirected !== false) throw fail('UV_CURRENT_RESPONSE_IDENTITY', 'Response URL or redirect changed')
      const mime = (receipt.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
      const acceptedMimes = ['chunk', 'common'].includes(kind)
        ? ['application/javascript', 'text/javascript', 'application/x-javascript'] : ['text/html', 'application/xhtml+xml']
      if (!acceptedMimes.includes(mime)) throw fail('UV_CURRENT_MIME', 'Unexpected response media type')
      let text
      try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) }
      catch { throw fail('UV_CURRENT_UTF8', 'Invalid original UTF-8') }
      if (receipt.headers['cf-mitigated']?.toLowerCase() === 'challenge'
        || /<title[^>]*>\s*(?:just a moment|access denied|attention required|request rejected|security check)/i.test(text)) throw fail('UV_CURRENT_ACCESS_CHALLENGE', 'Access challenge response')
      if (!text.trim()) throw fail('UV_CURRENT_EMPTY', 'Empty original response')
      read.check()
      return { text, responseUrl: receipt.responseUrl }
    } catch (error) {
      let selectedError = error
      try { read.check() } catch (boundary) { selectedError = boundary }
      closed = true; terminalReason = selectedError
      read.abort(selectedError)
      throw selectedError
    } finally {
      active = false
      if (!receipt.bodyComplete) cancel(reader || response?.body)
      try { reader?.releaseLock() } catch { /* An ignored pending read must not delay closure. */ }
      try { finishReceipt() } finally { read.close() }
    }
  }
  return { allow, get, close() { closed = true; terminalReason ||= fail('UV_CURRENT_CLOSED', 'Collector is closed') } }
}

function readModel(lifetime, read, input) {
  lifetime.check()
  let value
  try { value = read(input) }
  catch (error) { lifetime.check(); throw parserFailure(error.message || 'Current native model rejected') }
  lifetime.check()
  return value
}
function jobFrom(pair) {
  const row = pair.nativeDetailRecord
  return { source: 'ultravioletteautomotive', company: 'Ultraviolette Automotive',
    jobId: pair.nativeRoleId, id: pair.nativeRoleId, requisitionId: row.Job_Opening_ID ?? null,
    title: row.Posting_Title, sourceUrl: pair.sourceUrl, applyUrl: pair.sourceUrl, link: pair.sourceUrl,
    applicationLinkSource: 'public-native-role-page', applicationVisited: false,
    country: pair.country, city: row.City ?? null, state: pair.state, nativeState: row.State ?? null,
    sourceStateQualified: pair.state !== null,
    location: [row.City, pair.state, pair.country].filter(Boolean).join(', '), employmentType: row.Job_Type ?? null,
    experienceRequired: null, postingDate: null, postedAt: null, nativePublicationDate: null,
    firstEverPublication: null, closingDate: null,
    nativeDateOpened: pair.nativeDateOpened, nativeDateOpenedIsPublicationDate: false,
    nativeHiringOrganization: LEGAL_EMPLOYER, nativeListingRecord: pair.nativeListingRecord,
    nativeDetailRecord: row, nativeCanonicalUrl: pair.canonicalUrl,
    ...pair.criteria, sourceDetailStatus: 'complete', ...incomplete() }
}
function attachError(error, audit) {
  if (error && ['object', 'function'].includes(typeof error) && Object.isExtensible(error)) {
    try {
      if (!Object.hasOwn(error, 'nativeEvidence')) Object.defineProperty(error, 'nativeEvidence', { value: audit, configurable: true })
    } catch { /* Never replace a caller/transport error to attach diagnostics. */ }
  }
  return error
}

export async function runCurrentLayout3(input = {}) {
  const options = optionsFor(input)
  if (options.signal?.aborted) throw options.signal.reason
  const lifetime = deadline(options.overallTimeoutMs, 'UV_CURRENT_OVERALL_TIMEOUT', null, options.signal)
  const audit = { source: 'ultravioletteautomotive', collector: 'current-layout3-bounded', ...incomplete(),
    clockSource: options.now === undefined ? 'system' : 'caller-supplied', customTransport: input.fetchImpl !== undefined,
    limits: Object.fromEntries(Object.keys(LIMITS).map(name => [name, options[name]])),
    startedAt: null, completedAt: null, responses: [], requestsDispatched: 0, retainedBodyBytes: 0,
    rawObservedRecordCount: null, selectedRoleIds: [], completedDetailPairs: 0, returnedJobCount: 0,
    closingContextQualified: false, heldRecords: [] }
  const scope = requestScope(options, audit, lifetime)
  let jobs = []
  try {
    audit.startedAt = options.clock()
    try {
      const publisher = await scope.get(ENTRY, 'publisher')
      const declaration = readModel(lifetime, readCurrentLayout3Publisher, { publisherHtml: publisher.text })
      const chunkUrl = scope.allow(declaration.chunkUrl), chunk = await scope.get(chunkUrl, 'chunk')
      const context = { publisherHtml: publisher.text, publisherChunk: chunk.text }
      const native = readModel(lifetime, readCurrentLayout3PublisherProgram, context)
      const boardUrl = scope.allow(native.boardUrl), board = await scope.get(boardUrl, 'board')
      context.boardHtml = board.text
      const declared = readModel(lifetime, readCurrentLayout3Declaration, context)
      const commonUrl = scope.allow(declared.commonUrl), common = await scope.get(commonUrl, 'common')
      context.program = common.text
      const opening = readModel(lifetime, readCurrentLayout3Board, context)
      audit.rawObservedRecordCount = opening.rows.length
      audit.heldRecords = opening.observations.map(row => ({ nativeRoleId: row.nativeRoleId, sourceUrl: row.sourceUrl,
        reasons: row.holds.length ? [...row.holds] : ['unread-native-detail-under-default-budget'] }))
      const selected = options.maxDetailPairs ? opening.observations.find(row => row.holds.length === 0) : null
      let first, second, held
      if (selected) {
        audit.selectedRoleIds.push(selected.nativeRoleId)
        held = audit.heldRecords.find(row => row.nativeRoleId === selected.nativeRoleId)
        held.reasons = ['unread-opening-native-detail', 'unread-closing-native-detail', 'unqualified-closing-context']
        const detailUrl = scope.allow(selected.sourceUrl)
        const detail = await scope.get(detailUrl, 'detail')
        first = readModel(lifetime, readCurrentLayout3Detail, { ...context, nativeRoleId: selected.nativeRoleId,
          requestedUrl: detailUrl, responseUrl: detail.responseUrl, detailHtml: detail.text })
        held.reasons = [...first.holds, 'unread-closing-native-detail', 'unqualified-closing-context']
        const closingDetail = await scope.get(detailUrl, 'detail')
        second = readModel(lifetime, readCurrentLayout3Detail, { ...context, nativeRoleId: selected.nativeRoleId,
          requestedUrl: detailUrl, responseUrl: closingDetail.responseUrl, detailHtml: closingDetail.text })
        audit.completedDetailPairs++
        held.reasons = [...new Set([...first.holds, ...second.holds,
          ...(isDeepStrictEqual(first, second) ? [] : ['opening-closing-native-detail-mismatch']), 'unqualified-closing-context'])]
      }
      // These are the already qualified URLs in reverse context order. Changed
      // closing declarations are fatal; they never authorize another request.
      const closingProgram = await scope.get(commonUrl, 'common')
      readModel(lifetime, readCurrentLayout3Board, { ...context, program: closingProgram.text })
      const closingBoard = await scope.get(boardUrl, 'board')
      const closingNative = readModel(lifetime, readCurrentLayout3Board, { ...context,
        boardHtml: closingBoard.text, program: closingProgram.text })
      if (!isDeepStrictEqual(opening, closingNative)) throw parserFailure('Complete opening and closing native context differs')
      const closingChunk = await scope.get(chunkUrl, 'chunk')
      readModel(lifetime, readCurrentLayout3PublisherProgram, { ...context, publisherChunk: closingChunk.text })
      const closingPublisher = await scope.get(ENTRY, 'publisher')
      const closing = readModel(lifetime, readCurrentLayout3Board, { publisherHtml: closingPublisher.text,
        publisherChunk: closingChunk.text, boardHtml: closingBoard.text, program: closingProgram.text })
      if (!isDeepStrictEqual(opening, closing)) throw parserFailure('Complete opening and closing native context differs')
      audit.closingContextQualified = true
      if (held) {
        held.reasons = held.reasons.filter(reason => reason !== 'unqualified-closing-context')
        if (!held.reasons.length && first.eligibleIndiaRole && second.eligibleIndiaRole) {
          jobs = [jobFrom(first)]
          audit.heldRecords = audit.heldRecords.filter(row => row !== held)
        }
      }
    } catch (error) {
      if (!budgetCodes.has(error?.code)) throw error
      lifetime.check()
      audit.incompleteCollectionFailure = { code: error.code, message: error.message }
      jobs = []
    }
    scope.close()
    lifetime.check()
    audit.returnedJobCount = jobs.length
    audit.completedAt = options.clock()
    if (options.onAudit) await lifetime.race(Promise.resolve().then(() => {
      lifetime.check()
      return options.onAudit(audit, { signal: lifetime.signal })
    }))
    lifetime.check()
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: ENTRY, firstParty: true,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: audit.responses.length,
      reportedTotal: null, indiaFacetCount: null, verifiedAt: audit.completedAt,
      reason: 'Bounded individual-role collection; native store/producer and complete company inventory remain unqualified.' })
  } catch (error) {
    // Caller cancellation has precedence, including immutable non-Error reasons.
    const selectedError = options.signal?.aborted ? options.signal.reason : error
    try { audit.completedAt ||= options.clock() } catch { /* Preserve the original failure if an injected clock also fails. */ }
    throw attachError(selectedError, audit)
  } finally { scope.close(); lifetime.abort(fail('UV_CURRENT_CLOSED', 'Collector is closed')); lifetime.close() }
}
