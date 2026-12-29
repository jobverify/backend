import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { hasDomainParkingLander, hasMinimalDomainParkingRedirect } from '../../scraper-support/utils/domainParking.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { GOODWORKER_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const REQUEST_TIMEOUT_MS = 10000
const PUBLIC_JOBS_SIGNAL_PATTERN =
  /\b(careers?|jobs?|current openings|open positions|apply now|discover roles|search jobs)\b/i
const ACCESS_STATUSES = new Set([401, 402, 403, 406, 407, 429, 451])
const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
const LANDER_URL = new URL('/lander', HOMEPAGE_URL).href

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const COMPANY_DOMAIN = PROVIDER_METADATA.companyDomain
export const VERIFIED_AT = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const FIRST_PARTY_TIMEOUT_URLS = [...PROVIDER_METADATA.firstPartyTimeoutUrls]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&#038;|&amp;/gi, '&')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const isReachableSurface = (surface = {}) =>
  Number.isInteger(surface?.status) && surface.status > 0

export const isExpectedTimedOutSurface = (surface = {}) =>
  surface?.errorKind === 'timeout'
  && !Number.isInteger(surface?.status)
  && surface?.html == null

export const isExpectedBlankFirstPartySurface = (surface = {}) =>
  Number(surface?.status) === 200
  && normalizeWhitespace(surface?.html) === ''

export const isUnexpectedReachableSurface = (surface = {}) =>
  isReachableSurface(surface)
  && !isExpectedBlankFirstPartySurface(surface)
  && PUBLIC_JOBS_SIGNAL_PATTERN.test(normalizeWhitespace(surface?.html))

const coverageError = message => Object.assign(new Error('GoodWorker ' + message), {
  failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

async function readCurrentParking({ fetchImpl = globalThis.fetch, signal }) {
  async function read(url) {
    const page = await boundedDeclaredPublicGet(url, {
      signal, timeoutMs: REQUEST_TIMEOUT_MS,
      overflowError: coverageError('public response exceeded its body limit'),
      fetchImpl: (target, options) => fetchImpl(target, { ...options, credentials: 'omit',
        headers: { Accept: 'text/html,application/xhtml+xml' } }),
    })
    const response = { ...page, headers: new Headers(page.headers) }
    const html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
    const challenge = isHttpAccessChallenge(response)
      || /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\bcf-chl-opt\b/i.test(html)
    if (challenge || ACCESS_STATUSES.has(page.status)) {
      throw Object.assign(buildHttpError(response, url), {
        abortRetries: true, accessChallenge: challenge, softFailure: true, upstreamOutage: true,
        failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false, sourceScopeComplete: false,
      })
    }
    if (page.status !== 200) throw buildHttpError(response, url)
    if (page.url !== url || !/^text\/html\b/i.test(page.headers['content-type'] ?? '')) {
      throw coverageError('verified public route returned an unexpected URL or content type')
    }
    return html
  }

  const homepage = await read(HOMEPAGE_URL)
  const careers = await read(CAREERS_URL)
  if (!hasMinimalDomainParkingRedirect(homepage) || !hasMinimalDomainParkingRedirect(careers)) {
    throw coverageError('configured entry pages no longer declare the verified parking route')
  }
  if (!hasDomainParkingLander(await read(LANDER_URL))) {
    throw coverageError('declared landing page no longer matches the verified parking provider')
  }

  return attachInventoryEvidence([], {
    status: 'coverage-gap', surface: CAREERS_URL, firstParty: false, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: 3, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: new Date().toISOString(), reason: 'goodworker-confirmed-parked-domain',
  })
}

export const createGoodWorkerScraper = () => ({
  async run({ probeUrl, ...options } = {}) {
    if (!probeUrl) return readCurrentParking(options)

    for (const url of FIRST_PARTY_TIMEOUT_URLS) {
      const surface = await probeUrl(url)

      if (isExpectedTimedOutSurface(surface) || isExpectedBlankFirstPartySurface(surface)) continue

      if (isUnexpectedReachableSurface(surface)) {
        throw new Error(
          `${COMPANY} public jobs surface now appears reachable: ${surface.finalUrl || surface.url}`,
        )
      }

      if (isReachableSurface(surface)) {
        throw new Error(
          `${COMPANY} official first-party route now appears reachable or changed materially: ${surface.finalUrl || surface.url}`,
        )
      }

      throw new Error(`${COMPANY} verified timed-out surface changed materially: ${surface.url}`)
    }

    return []
  },
})

export const run = async (options = {}) => createGoodWorkerScraper().run(options)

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
