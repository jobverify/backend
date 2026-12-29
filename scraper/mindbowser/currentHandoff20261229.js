import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'mindbowser'
export const CAREERS_URL = 'https://www.mindbowser.com/careers/'
export const HRONE_SHORT_URL = 'https://hr-1.in/829c17'
export const HRONE_PORTAL_PATH = 'https://career.hrone.cloud/career-portal'
const TITLE = 'Careers - Healthcare Solutions | Mindbowser'

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE, code: 'MINDBOWSER_PUBLIC_HANDOFF_GAP', failureKind: 'surface_drift_or_fail_closed', sourceScopeComplete: false, ...fields,
})

function officialPublisher(body) {
  const { titles, metas } = activeHead(body)
  const document = readNativeDocument(body)
  const challenge = titles.some(title => /^(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in|you are being redirected)/i.test(title))
    || document.nodes(node => node.tag === 'form' && /^(?:challenge-form|cf-challenge-form)$/i.test(node.attrs.id ?? '')
      || node.tag === 'script' && /(?:\b_cf_chl_opt\s*=|\bsucuri_cloudproxy_js\s*=)/i.test(node.raw ?? '')).length > 0
  if (challenge) throw gap('Mindbowser Careers returned an HTTP 200 access challenge', {
    status: 200, httpStatus: 200, requestedUrl: CAREERS_URL, responseUrl: CAREERS_URL,
    accessChallenge: true, failureKind: 'blocked_or_access_denied',
  })

  const canonical = document.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const activeLink = document.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, CAREERS_URL)
    && new URL(node.attrs.href, CAREERS_URL).href === HRONE_SHORT_URL && /^Current Openings\b/i.test(document.text(node)))
  const officialContact = document.nodes(node => node.tag === 'a' && /^mailto:ta@mindbowser\.com(?:\?|$)/i.test(node.attrs.href ?? '')).length > 0
  if (titles.length !== 1 || titles[0] !== TITLE || canonical.length !== 1 || canonical[0].attrs.href !== CAREERS_URL
    || !metas.some(item => item.property === 'og:url' && item.content === CAREERS_URL) || !activeLink.length || !officialContact) {
    throw gap('The Mindbowser employer identity or its exact Current Openings declaration changed')
  }
  return { title: TITLE, careerPage: CAREERS_URL, currentOpeningsUrl: HRONE_SHORT_URL }
}

function publicRoutingMetadata(value) {
  if (!value || !URL.canParse(value, HRONE_SHORT_URL)) return null
  const target = new URL(value, HRONE_SHORT_URL)
  if (`${target.origin}${target.pathname}` !== HRONE_PORTAL_PATH || target.username || target.password || target.hash
    || target.searchParams.size !== 4 || target.searchParams.get('dc') !== 'mindbowser'
    || !['appId', 'rqt', 'cc'].every(key => target.searchParams.get(key))) return null
  return { portal: HRONE_PORTAL_PATH, namedTenant: 'mindbowser', queryParameterNames: ['appId', 'cc', 'dc', 'rqt'], destinationRequestSent: false }
}

export async function runCurrentMindbowser(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const sourceTimeoutMs = options.sourceTimeoutMs ?? 45000
  const requestTimeoutMs = options.requestTimeoutMs ?? 15000
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 180000
    || !Number.isSafeInteger(requestTimeoutMs) || requestTimeoutMs < 1 || requestTimeoutMs > 15000) {
    throw RangeError('Invalid Mindbowser public read deadline')
  }
  const deadline = AbortSignal.timeout(sourceTimeoutMs)
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline
  let employer = null
  let handoff = null
  let officialResponse
  let shortReceipt
  const io = createFirstPartyDocumentReader({
    ...options, signal, sourceTimeoutMs, requestTimeoutMs,
    async fetchImpl(input, init) {
      const response = await fetchImpl(input, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      officialResponse = { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') }
      await requireNativeHttpResponse(response, input, {
        context: 'Mindbowser official public Careers', signal: init.signal, callerSignal: options.signal ?? null,
      })
      return response
    },
  }, { source: SOURCE, urls: [CAREERS_URL] })

  const audit = () => {
    const stats = io.stats()
    const receipts = stats.receipts.map(row => ({ ...row, ...officialResponse }))
    if (shortReceipt) receipts.push({ ...shortReceipt })
    return { source: SOURCE, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false, sourceScopeComplete: false,
      employer, handoff, ...stats, requests: receipts.length, receipts }
  }
  const inventory = (reason, evidence) => normalizeInventoryEvidence({
    status: 'coverage-gap', surface: HRONE_SHORT_URL, firstParty: employer !== null, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: evidence.requests, reportedTotal: null, indiaFacetCount: null, reason,
  })

  try {
    const { body } = await io.read(CAREERS_URL)
    employer = officialPublisher(body)
    shortReceipt = { requestedUrl: HRONE_SHORT_URL, method: 'GET', requestedAt: new Date().toISOString(), status: null, bodyComplete: false }
    try {
      await boundedDeclaredPublicGet(HRONE_SHORT_URL, {
        signal, timeoutMs: requestTimeoutMs, overflowError: gap('Mindbowser’s public HROne routing response exceeded the byte limit'),
        async fetchImpl(input, init) {
          const response = await fetchImpl(input, { ...init, credentials: 'omit', cache: 'no-store', headers: { ...init.headers, Accept: 'text/html' } })
          Object.assign(shortReceipt, { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') })
          if (response.status === 302 && response.url === input && !isHttpAccessChallenge(response)) {
            handoff = publicRoutingMetadata(response.headers.get('location'))
            await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
            if (!handoff) throw gap('Mindbowser’s public HROne redirect destination changed', { httpStatus: 302, requestedUrl: input })
            return { status: response.status, url: response.url, headers: new Headers(), body: null }
          }
          await requireNativeHttpResponse(response, input, {
            context: 'Mindbowser declared public HROne routing link', signal: init.signal, callerSignal: options.signal ?? null,
          })
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw gap('Mindbowser’s public HROne routing response changed', { httpStatus: 200, requestedUrl: input })
        },
      })
    } finally {
      shortReceipt.completedAt = new Date().toISOString()
    }
    const evidence = audit()
    const jobs = []
    attachInventoryEvidence(jobs, inventory('Mindbowser’s public Careers declares the HROne tenant handoff. The portal leaves current vacancy totals unverified.', evidence))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: evidence, configurable: true })
    return jobs
  } catch (cause) {
    options.signal?.throwIfAborted()
    const error = cause instanceof Error ? cause : gap('Mindbowser’s public hiring publisher could not be read')
    const transportCode = error.cause?.code ?? (error.code === 'MINDBOWSER_PUBLIC_HANDOFF_GAP' ? null : error.code)
    const evidence = audit()
    Object.assign(error, { abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      ...(error.httpStatus == null && (transportCode || error.name === 'TimeoutError') ? {
        softFailure: true, failureKind: 'network_or_timeout', ...(transportCode ? { transportCode } : {}),
      } : {}), inventoryEvidence: inventory(error.message, evidence), nativeCollectionEvidence: evidence })
    throw error
  } finally {
    io.close()
  }
}
