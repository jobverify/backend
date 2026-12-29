import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'

export const SOURCE = 'aptean'
export const CAREERS_URL = 'https://careers.aptean.com/jobs?country=India'
const ROOT = 'https://careers.aptean.com/'
const CORPORATE_ALIAS = 'https://www.aptean.com/careers'
const CORPORATE_CAREERS = 'https://www.aptean.com/en-US/careers'
const OPEN_JOBS = 'https://careers.aptean.com/jobs'
const ACCESS_LOCATION = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i

function verifyPublisher(html, url) {
  const document = readNativeDocument(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const titles = activeHead(html).titles
  if (canonical.length !== 1 || canonical[0].attrs.href !== url || titles.length !== 1 || !/^Careers at Aptean\b/.test(titles[0])
    || document.nodes(node => node.tag === 'base').length) {
    throw firstPartyFailure(SOURCE, 'The current public Aptean careers identity changed', { failureKind: 'surface_drift_or_fail_closed', requestedUrl: url })
  }
  return document
}

export async function run(options = {}) {
  const request = options.fetchImpl ?? globalThis.fetch
  const deadline = AbortSignal.timeout(options.sourceTimeoutMs ?? 75_000)
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline
  const receipts = []
  const sourceAudit = { source: SOURCE, publicRequestReceipts: receipts, companyGlobalTotal: null, companyIndiaTotal: null,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false }
  const failure = (message, fields = {}) => firstPartyFailure(SOURCE, message, { sourceAudit, sourceScopeComplete: false,
    failureKind: 'coverage_gap', ...fields })

  const read = async (url, expectedRedirect) => {
    signal.throwIfAborted()
    const receipt = { requestedUrl: url, method: 'GET', requestedAt: new Date().toISOString(), bodyComplete: false }
    receipts.push(receipt)
    const original = await boundedDeclaredPublicGet(url, { signal, timeoutMs: options.requestTimeoutMs ?? 15_000,
      overflowError: failure('Original Aptean public page exceeded its bounded response size', { requestedUrl: url }),
      fetchImpl: async (requested, init) => {
        const response = await request(requested, { ...init, credentials: 'omit', cache: 'no-store' })
        const location = response.headers.get('location')
        Object.assign(receipt, { status: response.status, responseUrl: response.url, location,
          contentType: response.headers.get('content-type'), retryAfter: response.headers.get('retry-after') })
        if (response.status === 423 || response.headers.get('x-vercel-mitigated') === 'challenge' || ACCESS_LOCATION.test(location ?? '')) {
          const error = buildHttpError(response, requested)
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw Object.assign(error, { abortRetries: true, softFailure: true, upstreamOutage: true,
            failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false, sourceScopeComplete: false })
        }
        if (expectedRedirect && response.status === 302 && response.url === url && !response.redirected
          && !isHttpAccessChallenge(response) && location && URL.canParse(location, url) && new URL(location, url).href === expectedRedirect) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          return { status: response.status, url: response.url, headers: response.headers, body: null }
        }
        await requireNativeHttpResponse(response, requested, { context: 'Exact Aptean careers response', signal: init.signal, callerSignal: options.signal })
        if (expectedRedirect) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw failure('The exact Aptean recruiting redirect changed', { requestedUrl: url, status: response.status, failureKind: 'surface_drift_or_fail_closed' })
        }
        return response
      },
    })
    if (expectedRedirect) return null
    if (!/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(original.headers['content-type'] ?? '')) {
      throw failure('Unexpected current public Aptean careers MIME', { requestedUrl: url, status: original.status })
    }
    const bytes = Buffer.from(original.bodyBase64, 'base64')
    Object.assign(receipt, { bodyComplete: true, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  }

  try {
    await read(CAREERS_URL, ROOT)
    const root = verifyPublisher(await read(ROOT), ROOT)
    const notice = root.nodes(node => node.tag === 'p').map(root.text)
      .find(text => /^Our online careers and application system is currently experiencing a temporary service disruption\./.test(text))
    if (!notice || !root.nodes(node => node.tag === 'a' && node.attrs.href === CORPORATE_ALIAS
      && /visit our careers section/i.test(root.text(node))).length) throw failure('The current Aptean publisher outage notice or Careers declaration changed')
    sourceAudit.publisherOutage = { url: ROOT, notice }
    await read(CORPORATE_ALIAS, CORPORATE_CAREERS)
    const corporate = verifyPublisher(await read(CORPORATE_CAREERS), CORPORATE_CAREERS)
    if (!corporate.nodes(node => node.tag === 'a' && node.attrs.href === OPEN_JOBS
      && ['Open Jobs', 'Search all jobs'].includes(corporate.text(node))).length) throw failure('The current Aptean open-jobs declaration changed')
    await read(OPEN_JOBS, ROOT)
    throw failure('Aptean reports a temporary careers outage and its declared jobs link returns to the same notice', {
      requestedUrl: OPEN_JOBS, status: 302, failureKind: 'upstream_inventory_unavailable', upstreamOutage: true,
    })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error instanceof Error && Object.isExtensible(error)) error.sourceAudit ??= sourceAudit
    throw error
  }
}
