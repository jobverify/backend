import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'panasonic'
export const INDIA_CORPORATE_URL = 'https://www.panasonic.com/in/corporate.html'
export const INDIA_CAREERS_URL = 'https://www.panasoniccareersindia.in/'
const ACCESS_STATUSES = new Set([401, 403, 429, 451])
const TLS_CODES = new Set(['CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'CERT_UNTRUSTED', 'CERT_REVOKED',
  'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_GET_ISSUER_CERT'])
const CHALLENGE = /<title[^>]*>\s*(?:Just a moment|Access denied|Attention required)|\bcf-chl-opt\b|sucuri_cloudproxy_js|<h1[^>]*>\s*verify you are human/i

export function hasVerifiedIndiaCareersLink(html) {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const careers = document.nodes(node => node.tag === 'a' && document.text(node) === 'Careers')
  return titles.length === 1 && titles[0] === 'About Us - Panasonic India'
    && canonicals.length === 1 && canonicals[0].attrs.href === INDIA_CORPORATE_URL
    && document.nodes(node => node.tag === 'base').length === 0
    && careers.length > 0 && careers.every(link => link.attrs.href === INDIA_CAREERS_URL)
}

function certificateCode(error) {
  const seen = new Set()
  for (let cause = error; cause && !seen.has(cause) && seen.size < 8; cause = cause.cause) {
    seen.add(cause)
    const code = cause.code
    if (typeof code === 'string' && (TLS_CODES.has(code) || /^ERR_(?:TLS|SSL)_[A-Z0-9_]+$/.test(code))) return code
  }
  return null
}

const accessChallenge = page => page.accessChallenge === true || page.headers?.['cf-mitigated'] === 'challenge'
  || page.headers?.['x-amzn-waf-action'] === 'challenge' || CHALLENGE.test(page.html ?? '')

async function fetchIndiaPage(url, { signal, fetchImpl = globalThis.fetch }) {
  const response = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 15000,
    overflowError: Error('Panasonic India public employment response exceeds its body budget'),
    fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store', headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    } }),
  })
  return { url: response.url, status: response.status, headers: response.headers,
    html: Buffer.from(response.bodyBase64, 'base64').toString('utf8') }
}

function inventoryHold(url, { page, tlsCode, publisherVerified, pagesFetched, readsAttempted, timestamp }) {
  const challenge = page ? accessChallenge(page) : false
  const denied = Boolean(page && (ACCESS_STATUSES.has(page.status) || challenge))
  let reason = 'panasonic-india-vacancy-inventory-unverified'
  if (tlsCode) {
    const stage = publisherVerified ? 'handoff' : 'publisher'
    reason = `panasonic-india-${stage}-tls-${tlsCode.toLowerCase().replace(/_/g, '-')}`
  } else if (denied) {
    reason = `panasonic-india-${challenge ? 'access-challenge' : 'access-denied'}-http-${page.status}`
  }
  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: SOURCE, publisherVerified, readsAttempted, surfaceStatus: page?.status ?? null, accessChallenge: challenge,
    ...(tlsCode ? { transportFailure: 'tls', tlsFailureCode: tlsCode } : {}),
    ...(denied ? { failureKind: 'blocked_or_access_denied' } : {}),
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: url, firstParty: publisherVerified,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched, verifiedAt: timestamp, reason })
}

export async function runCurrentPanasonicIndia({ fetchImpl, signal, now }) {
  let publisherVerified = false
  let readsAttempted = 0
  let pagesFetched = 0
  const read = async url => {
    signal?.throwIfAborted()
    readsAttempted++
    const page = await fetchIndiaPage(url, { fetchImpl, signal })
    signal?.throwIfAborted()
    if (page.url !== url) throw firstPartyFailure(SOURCE, 'Panasonic India public response changed destination')
    pagesFetched++
    return page
  }
  const held = (url, details) => inventoryHold(url, { ...details, publisherVerified, pagesFetched, readsAttempted, timestamp: now() })
  let url = INDIA_CORPORATE_URL
  try {
    const corporate = await read(url)
    if (ACCESS_STATUSES.has(corporate.status) || accessChallenge(corporate)) return held(url, { page: corporate })
    if (corporate.status !== 200 || !hasVerifiedIndiaCareersLink(corporate.html)) {
      throw firstPartyFailure(SOURCE, 'Panasonic India canonical corporate page or active domestic careers link changed')
    }
    publisherVerified = true
    url = INDIA_CAREERS_URL
    return held(url, { page: await read(url) })
  } catch (error) {
    signal?.throwIfAborted()
    const tlsCode = certificateCode(error)
    if (tlsCode) return held(url, { tlsCode })
    throw error
  }
}
