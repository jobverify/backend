import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'metroglobalsolutioncenter'
const ORIGIN = 'https://www.metro-gsc.in'
const HTML_PATHS = new Set(['/', '/careers', '/careers/jobs'])
const SEARCH_PATH = '/magsxa/magsearch/magresults/'
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

export function metroInventoryEvidence(requests, firstParty, reason) {
  return normalizeInventoryEvidence({
    status: 'coverage-gap',
    surface: `${ORIGIN}/careers/jobs`,
    firstParty,
    listingComplete: false,
    lifecycleCleanupAllowed: false,
    pagesFetched: requests,
    reportedTotal: null,
    indiaFacetCount: null,
    verifiedAt: null,
    reason,
  })
}

export function metroAccessFailure(url, status, pagesFetched = 1) {
  return firstPartyFailure(SOURCE, `Metro Global Solution Center access boundary at ${url}`, {
    source: SOURCE,
    status,
    httpStatus: status,
    requestedUrl: url,
    responseUrl: url,
    failureKind: 'blocked_or_access_denied',
    sourceScopeComplete: false,
    ...(status === 200 ? { accessChallenge: true } : {}),
    inventoryEvidence: metroInventoryEvidence(pagesFetched, pagesFetched > 1, 'Metro public publisher returned an access restriction'),
  })
}

function admitted(url, kind) {
  if (!URL.canParse(url)) return false
  const parsed = new URL(url)
  if (parsed.origin !== ORIGIN || parsed.username || parsed.password || parsed.hash) return false
  if (kind === 'page') return HTML_PATHS.has(parsed.pathname) && !parsed.search
  if (kind === 'search') return parsed.pathname === SEARCH_PATH && Boolean(parsed.search)
  return /^\/careers\/jobs\/[a-z0-9-]+$/i.test(parsed.pathname)
    && Boolean(parsed.searchParams.get('jid')) && parsed.searchParams.size === 1
}

export function createMetroPublicReader(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const caller = options.signal
  caller?.throwIfAborted()
  const sourceTimeoutMs = options.sourceTimeoutMs ?? 120000
  const requestTimeoutMs = options.requestTimeoutMs ?? 15000
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 180000
    || !Number.isSafeInteger(requestTimeoutMs) || requestTimeoutMs < 1 || requestTimeoutMs > 15000) {
    throw RangeError('Invalid Metro public read deadline')
  }
  const deadline = AbortSignal.timeout(sourceTimeoutMs)
  const signal = caller ? AbortSignal.any([caller, deadline]) : deadline
  const receipts = []
  let decodedBytes = 0
  let firstParty = false

  function evidence() {
    return {
      source: SOURCE,
      companyIndiaTotal: null,
      companyGlobalTotal: null,
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
      requests: receipts.length,
      decodedBytes,
      receipts: structuredClone(receipts),
    }
  }

  async function acquire(url, kind) {
    signal.throwIfAborted()
    if (!admitted(url, kind)) throw firstPartyFailure(SOURCE, 'Metro native request is outside the declared public source')
    const mime = kind === 'search' ? 'application/json' : 'text/html'
    const receipt = { requestedUrl: url, method: 'GET', status: null, bodyComplete: false }
    receipts.push(receipt)
    const original = await boundedDeclaredPublicGet(url, {
      signal,
      timeoutMs: requestTimeoutMs,
      overflowError: firstPartyFailure(SOURCE, 'Metro origin response exceeded the stream bound'),
      async fetchImpl(input, init) {
        const response = await fetchImpl(input, { ...init, credentials: 'omit', headers: { ...init.headers, Accept: mime } })
        Object.assign(receipt, {
          status: response.status,
          finalUrl: response.url,
          mime: response.headers.get('content-type'),
          retryAfter: response.headers.get('retry-after'),
        })
        await requireNativeHttpResponse(response, input, { context: 'Metro Global Solution Center official publisher', signal: init.signal, callerSignal: caller ?? null })
        const mediaType = receipt.mime?.split(';', 1)[0].toLowerCase()
        const hasExpectedType = kind === 'search' ? ['application/json', 'text/javascript'].includes(mediaType)
          : ['text/html', 'application/xhtml+xml'].includes(mediaType)
        if (!hasExpectedType) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw firstPartyFailure(SOURCE, 'Metro current publisher returned an unexpected native MIME')
        }
        return response
      },
    })
    const bytes = Buffer.from(original.bodyBase64, 'base64')
    decodedBytes += bytes.length
    Object.assign(receipt, { bodyComplete: true, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    const body = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    if (kind !== 'search' && ACCESS_PAGE.test(body)) throw metroAccessFailure(url, 200)
    return body
  }

  return {
    markPublisherVerified() { firstParty = true },
    async page(url) { return { status: 200, url, html: await acquire(url, 'page') } },
    async json(url) { return JSON.parse(await acquire(url, 'search')) },
    async text(url) { return acquire(url, 'detail') },
    holdEmpty(jobs) {
      attachInventoryEvidence(jobs, metroInventoryEvidence(receipts.length, firstParty, 'Metro native responses left the wider vacancy inventory unverified'))
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: evidence(), configurable: true })
      return jobs
    },
    annotateFailure(error) {
      caller?.throwIfAborted()
      if (error && typeof error === 'object' && Object.isExtensible(error)) {
        Object.assign(error, {
          softFailure: true,
          abortRetries: true,
          sourceScopeComplete: false,
          lifecycleCleanupAllowed: false,
          inventoryEvidence: metroInventoryEvidence(receipts.length, firstParty, error.message),
          nativeCollectionEvidence: evidence(),
        })
      }
      return error
    },
  }
}
