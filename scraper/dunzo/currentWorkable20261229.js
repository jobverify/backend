import { createHash } from 'node:crypto'

import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { createNativeGetSource } from '../../scraper-support/native-sources/publicNativeGetSources/nativeCareers.js'
import { createPublicPageReader } from '../../scraper-support/native-sources/publicNativeGetSources/safeTransport.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'dunzo'
const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451, 999])
const challengeHTML = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in|security verification|verify you are human|checking your browser|captcha)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|px-captcha|id=["']challenge-form/i

export async function runDunzoCurrent(board, options) {
  options.signal?.throwIfAborted()
  if ((options.fetchText || options.fetchJson) && !options.fetchImpl) throw Error('Public native GET: original HTTP provenance required')
  const maxJobs = options.maxJobs === Infinity ? null : options.maxJobs ?? null
  if (maxJobs !== null && (!Number.isSafeInteger(maxJobs) || maxJobs < 0)) throw RangeError('Invalid Dunzo maxJobs')
  const timeoutMs = options.timeoutMs ?? 600000
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 600000) throw RangeError('Invalid Dunzo source timeout')
  const time = typeof options.now === 'function' ? options.now() : options.now ?? new Date()
  const observedAt = time instanceof Date && Number.isFinite(time.getTime()) ? time.toISOString() : time
  if (typeof observedAt !== 'string' || !Number.isFinite(Date.parse(observedAt))) throw RangeError('Invalid Dunzo observation clock')
  const signal = AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(options.signal ? [options.signal] : [])])
  const receipts = []
  let terminal

  const stop = (receipt, reason, blocked) => {
    if (terminal) throw terminal
    terminal = firstPartyFailure(SOURCE, reason, { source: SOURCE, code: 'DUNZO_COVERAGE_GAP', status: receipt.status, httpStatus: receipt.status,
      requestUrl: receipt.url, requestedUrl: receipt.url, responseUrl: receipt.finalUrl, accessChallenge: receipt.accessChallenge,
      retryAfter: receipt.retryAfter, softFailure: true, abortRetries: true, sourceScopeComplete: false,
      failureKind: blocked ? 'blocked_or_access_denied' : 'surface_drift_or_fail_closed', lifecycleCleanupAllowed: false })
    throw terminal
  }

  const inspectHeaders = (info, finalUrl = info.url) => {
    const receipt = receipts.at(-1)
    const headers = new Headers(info.headers), location = headers.get('location')
    const account = location && URL.canParse(location, info.url) && /\b(?:login|sign[ -]?in|authwall|checkpoint)\b/i.test(new URL(location, info.url).pathname)
    const accessChallenge = isHttpAccessChallenge({ headers }) || Boolean(account)
    Object.assign(receipt, { status: info.status, finalUrl, contentType: headers.get('content-type'), retryAfter: headers.get('retry-after'), accessChallenge })
    if (accessChallenge || accessStatuses.has(info.status)) stop(receipt, `Workable access held at HTTP ${info.status}`, true)
    if (info.url === board && (info.status !== 200 || finalUrl !== board)) stop(receipt, `Workable board returned HTTP ${info.status} with unreviewed response identity`, false)
  }

  const fetchImpl = options.fetchImpl && (async (url, init) => {
    const response = await options.fetchImpl(url, init)
    try { inspectHeaders({ url: String(url), status: response.status, headers: response.headers }, response.url) }
    catch (error) { void disposeResponseBody(response, { bestEffort: true }).catch(() => {}); throw error }
    return response
  })

  const io = createPublicPageReader({ ...options, fetchImpl, signal, async onResponseHeaders(info) {
    inspectHeaders(info)
    await options.onResponseHeaders?.(info)
  } })

  const read = async url => {
    signal.throwIfAborted()
    if (terminal) throw terminal
    const receipt = { url, bodyComplete: false }
    receipts.push(receipt)
    const page = await io.read(url)
    const body = Buffer.from(page.bodyBase64 ?? '', 'base64')
    Object.assign(receipt, { status: page.status, finalUrl: page.url, bodyComplete: true, bytes: body.length,
      sha256: createHash('sha256').update(body).digest('hex') })
    if (page.status === 200 && (page.transportQualified === false || /^text\/html\b/i.test(receipt.contentType ?? '') && challengeHTML.test(body.toString('utf8')))) {
      receipt.accessChallenge = true
      stop(receipt, 'Workable board returned an HTTP 200 access challenge', true)
    }
    return page
  }

  try {
    let openingBoard = await read(board)
    const jobs = await createNativeGetSource(SOURCE).run({ ...options, now: observedAt, signal, fetchPage(url) {
      if (terminal) throw terminal
      if (url === board && openingBoard) {
        const original = openingBoard
        openingBoard = null
        return original
      }
      return read(url)
    } })
    if (terminal) throw terminal
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    if (!terminal) throw error
    terminal.inventoryEvidence = normalizeInventoryEvidence({ status: 'coverage-gap', surface: board, firstParty: false,
      listingComplete: false, pagesFetched: receipts.filter(receipt => receipt.status !== undefined).length,
      reportedTotal: null, indiaFacetCount: null, verifiedAt: null, reason: terminal.message })
    terminal.nativeCollectionEvidence = { source: SOURCE, receipts, companyIndiaTotal: null, companyGlobalTotal: null,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false }
    throw terminal
  }
}
