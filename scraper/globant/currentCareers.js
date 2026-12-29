import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { buildHttpError } from '../../scraper-support/utils/fetch.js'

const SOURCE = 'globant'
export const CAREERS_URL = 'https://career.globant.com/'
const accessRoute = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const networkCodes = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET',
  'ERR_TLS_CERT_ALTNAME_INVALID', 'CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'])

export async function readCurrentGlobant({ fetchImpl = globalThis.fetch, signal, requestTimeoutMs = 15_000 } = {}) {
  signal?.throwIfAborted()
  const receipt = { requestedUrl: CAREERS_URL, method: 'GET', requestedAt: new Date().toISOString(), bodyComplete: false }
  const sourceAudit = { source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    companyIndiaTotal: null, companyGlobalTotal: null, publicRequestReceipts: [receipt] }
  const failure = (message, fields = {}) => firstPartyFailure(SOURCE, message, { sourceAudit, requestedUrl: CAREERS_URL,
    sourceScopeComplete: false, failureKind: 'coverage_gap', ...fields })
  let page
  try {
    page = await boundedDeclaredPublicGet(CAREERS_URL, {
      signal, timeoutMs: requestTimeoutMs, overflowError: failure('Original Globant careers response exceeded its byte budget'),
      fetchImpl: async (url, init) => {
        const response = await fetchImpl(url, { ...init, credentials: 'omit', cache: 'no-store' })
        Object.assign(receipt, { status: response.status, responseUrl: response.url,
          location: response.headers.get('location'), contentType: response.headers.get('content-type'),
          retryAfter: response.headers.get('retry-after') })
        if (response.status === 423 || response.headers.get('x-vercel-mitigated') === 'challenge' || accessRoute.test(receipt.location ?? '')) {
          const error = buildHttpError(response, url)
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw Object.assign(error, { abortRetries: true, softFailure: true, upstreamOutage: true,
            sourceScopeComplete: false, lifecycleCleanupAllowed: false, failureKind: 'blocked_or_access_denied' })
        }
        await requireNativeHttpResponse(response, url, { context: 'Exact Globant careers publisher', signal: init.signal, callerSignal: signal })
        return response
      },
    })
  } catch (error) {
    signal?.throwIfAborted()
    const code = error?.cause?.code ?? error?.code
    if (networkCodes.has(code) || error?.name === 'TimeoutError') {
      const transportCode = code ?? error.name
      receipt.transportCode = transportCode
      sourceAudit.transportFailure = { requestedUrl: CAREERS_URL, code: transportCode }
      throw failure('Exact Globant careers publisher transport failed', { cause: error, code: transportCode, transportCode,
        abortRetries: code === 'ENOTFOUND' || code === 'ERR_TLS_CERT_ALTNAME_INVALID' || code === 'CERT_HAS_EXPIRED'
          || code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', upstreamOutage: true, failureKind: 'network_or_timeout' })
    }
    if (error instanceof Error && Object.isExtensible(error)) error.sourceAudit ??= sourceAudit
    throw error
  }
  const bytes = Buffer.from(page.bodyBase64, 'base64')
  Object.assign(receipt, { bytes: bytes.length, bodyComplete: true, sha256: createHash('sha256').update(bytes).digest('hex') })
  throw failure('Current Globant job inventory or public recruiting declaration remains unavailable')
}
