import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'odico'
export const COMPANY = 'Odico'
export const HOMEPAGE_URL = 'https://odico.com/'
export const SEDO_SALE_URL = 'https://sedo.com/search/details/?domain=odico.com&campaignId=329145&origin=sales_lander_15'

// Historical archive controls. The registered read uses HOMEPAGE_URL only.
export const VERIFIED_AT = '2026-07-13'
export const PARKED_ROUTE_URLS = [
  HOMEPAGE_URL,
  'https://odico.com/careers',
  'https://odico.com/jobs',
  'http://www.odico.com/',
  'http://www.odico.com/careers',
]
export const UNRESOLVED_DOMAIN_URLS = [
  'https://odico.dk/',
  'https://www.odico.dk/',
]

const redirectStatuses = new Set([301, 302, 303, 307, 308])
const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const coverage = { failureKind: 'coverage_gap', softFailure: true, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false }

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcurrent openings\b/i,
  /\bopen positions?\b/i,
  /\bjob openings?\b/i,
  /\bopen roles?\b/i,
  /\bjoin our team\b/i,
  /\bwe(?:'|&#8217;|&#x2019;|&rsquo;)?re hiring\b/i,
  /\bapply now\b/i,
  /\bapply here\b/i,
  /jobs\.lever\.co/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /ashbyhq\.com/i,
  /workdayjobs/i,
  /myworkdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /breezy\.hr/i,
]

const DNS_RESOLUTION_FAILURE_PATTERNS = [
  /\bgetaddrinfo\s+enotfound\b/i,
  /\benotfound\b/i,
  /\bthe remote name could not be resolved\b/i,
  /\bname or service not known\b/i,
  /\bnxdomain\b/i,
  /\benodata\b/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&rsquo;|&#x27;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const escapeRegExp = (value) => String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const hasPublicJobsSignal = (value) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(value ?? '')))

export const hasDnsResolutionFailure = (value) =>
  DNS_RESOLUTION_FAILURE_PATTERNS.some((pattern) => pattern.test(String(value ?? '')))

export const hasVerifiedSedoParkingSignal = (html, domain) => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page)
  const domainPattern = new RegExp(`domain=${escapeRegExp(domain)}`, 'i')

  return /<title>\s*Just a moment\.\.\.\s*<\/title>/i.test(page)
    && normalized.includes('Enable JavaScript and cookies to continue')
    && /cZone:\s*['"]sedo\.com['"]/i.test(page)
    && domainPattern.test(page)
    && /origin=sales_lander_15/i.test(page)
}

export const isVerifiedParkedFirstPartySurface = (page = {}, domain) =>
  Number(page?.status) === 403
  && hasVerifiedSedoParkingSignal(page?.html, domain)
  && !hasPublicJobsSignal(page?.html)

export const isVerifiedUnresolvedFirstPartySurface = (page = {}) => {
  const normalizedText = normalizeWhitespace(page?.html)

  return String(page?.status) === 'DNS_ERROR'
    || (
      String(page?.status) === 'FETCH_ERROR'
      && hasDnsResolutionFailure(page?.errorMessage)
      && normalizedText === ''
    )
}

const coverageError = (message, details = {}) => Object.assign(new Error('Odico ' + message), coverage, details)

const defaultFetchPage = async (url, { fetchImpl, signal }) => {
  const page = await boundedDeclaredPublicGet(url, {
    signal, timeoutMs: 15000, overflowError: coverageError('public response exceeded the body limit'),
    fetchImpl: (target, options) => fetchImpl(target, { ...options, credentials: 'omit',
      headers: { Accept: 'text/html,application/xhtml+xml' } }),
  })
  return { ...page, headers: new Headers(page.headers), location: page.headers.location ?? null,
    html: Buffer.from(page.bodyBase64, 'base64').toString('utf8') }
}

export const createOdicoScraper = () => ({
  async run({ fetchPage = defaultFetchPage, fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
    signal?.throwIfAborted()
    const page = await fetchPage(HOMEPAGE_URL, { fetchImpl, signal })
    signal?.throwIfAborted()
    if (page?.url !== HOMEPAGE_URL) {
      throw coverageError('configured public response left the requested route', { requestedUrl: HOMEPAGE_URL, responseUrl: page?.url ?? null })
    }
    const accessChallenge = isHttpAccessChallenge(page) || page.accessChallenge === true
      || /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\b_?cf_chl_opt\b|\/cdn-cgi\/challenge-platform\//i.test(page.html ?? '')
    if (accessChallenge || accessStatuses.has(page.status)) {
      throw Object.assign(buildHttpError(page, HOMEPAGE_URL), { ...coverage, accessChallenge,
        failureKind: 'blocked_or_access_denied', upstreamOutage: true })
    }
    const redirect = redirectStatuses.has(page.status)
    const details = { httpStatus: page.status, requestedUrl: HOMEPAGE_URL, location: page.location ?? null }
    if (hasPublicJobsSignal(page.html)) throw coverageError('configured public route now appears to expose jobs and requires qualification', details)
    if (!redirect || page.location !== SEDO_SALE_URL) {
      throw coverageError(redirect ? 'configured homepage returned an unverified redirect' : 'configured homepage no longer declares the reviewed sale route', details)
    }
    const jobs = attachInventoryEvidence([], { status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: false,
      pagesFetched: 1, listingComplete: false, lifecycleCleanupAllowed: false, reportedTotal: null,
      indiaFacetCount: null, verifiedAt: now(), reason: 'odico-configured-homepage-declares-sedo-domain-sale-redirect',
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...details,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null } })
    return jobs
  },
})

export const run = async (options = {}) => createOdicoScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
