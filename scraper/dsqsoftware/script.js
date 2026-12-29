import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isIP } from 'node:net'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import {
  DEFAULT_DNS_LOOKUP_TIMEOUT_MS,
  resolveHostAddressesWithTimeout,
} from '../../scraper-support/utils/dnsHostResolution.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { DSQ_SOFTWARE_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const VERIFIED_AT = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const DNS_LOOKUP_TIMEOUT_MS = DEFAULT_DNS_LOOKUP_TIMEOUT_MS
const configuredUrl = PROVIDER_METADATA.companyCareerPage
const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const dnsUnavailableCodes = new Set(['ENOTFOUND', 'ENODATA', 'EAI_AGAIN'])
const unknownInventory = {
  sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  companyIndiaTotal: null, companyGlobalTotal: null,
}

export const CANDIDATE_FIRST_PARTY_URLS = [
  'https://dsqsoftware.com/',
  'https://www.dsqsoftware.com/',
  'https://dsqsoftware.com/careers',
  'https://www.dsqsoftware.com/careers',
  'https://dsqsoftware.com/jobs',
  'https://www.dsqsoftware.com/jobs',
  'https://dsqsoftware.co.in/',
  'https://www.dsqsoftware.co.in/',
  'https://dsqsoftware.co.in/careers',
  'https://www.dsqsoftware.co.in/careers',
  'https://dsqworld.com/',
  'https://www.dsqworld.com/',
  'https://dsqworld.com/careers',
  'https://www.dsqworld.com/careers',
]

export const CANDIDATE_FIRST_PARTY_HOSTS = [
  'dsqsoftware.com',
  'www.dsqsoftware.com',
  'careers.dsqsoftware.com',
  'jobs.dsqsoftware.com',
  'dsqsoftware.co.in',
  'www.dsqsoftware.co.in',
  'careers.dsqsoftware.co.in',
  'jobs.dsqsoftware.co.in',
  'dsqworld.com',
  'www.dsqworld.com',
  'careers.dsqworld.com',
  'jobs.dsqworld.com',
]

export const hasResolvableFirstPartyHost = (addresses) =>
  Array.isArray(addresses) && addresses.length > 0

export const resolveHosts = async (
  hosts = CANDIDATE_FIRST_PARTY_HOSTS,
  {
    resolve4Impl,
    resolve6Impl,
    timeoutMs = DNS_LOOKUP_TIMEOUT_MS,
  } = {},
) => resolveHostAddressesWithTimeout(hosts, {
  resolve4Impl,
  resolve6Impl,
  timeoutMs,
})

const dnsUnavailable = (cause, message) => Object.assign(new Error(message, { cause }), {
  name: 'DsqSoftwareDnsUnavailableError', code: 'DSQ_SOFTWARE_DNS_UNAVAILABLE', source: SOURCE,
  failureKind: 'network_or_timeout', softFailure: true, upstreamOutage: true, abortRetries: true,
  ...unknownInventory,
})

const coverageError = message => Object.assign(new Error(message), {
  failureKind: 'coverage_gap', softFailure: true, abortRetries: true, ...unknownInventory,
})

async function inspectConfiguredOrigin({ fetchImpl = globalThis.fetch, signal }) {
  let page
  try {
    page = await boundedDeclaredPublicGet(configuredUrl, {
      signal, timeoutMs: 10000,
      fetchImpl: (target, options) => fetchImpl(target, { ...options, credentials: 'omit',
        headers: { Accept: 'text/html,application/xhtml+xml' } }),
      overflowError: coverageError('DSQ Software configured origin returned an oversized public response'),
    })
  } catch (error) {
    signal?.throwIfAborted()
    if (dnsUnavailableCodes.has(error?.cause?.code ?? error?.code)) {
      throw dnsUnavailable(error, 'DSQ Software configured hostname dsqsoftware.com could not be resolved; employer vacancy inventory is unknown')
    }
    throw error
  }

  const response = { ...page, headers: new Headers(page.headers) }
  const html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
  const challenge = isHttpAccessChallenge(response)
    || /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\bcf-chl-opt\b/i.test(html)
  if (challenge || accessStatuses.has(page.status)) throw Object.assign(buildHttpError(response, configuredUrl), {
    accessChallenge: challenge, failureKind: 'blocked_or_access_denied', abortRetries: true,
    softFailure: true, upstreamOutage: true, ...unknownInventory,
  })
  if (page.status !== 200) throw Object.assign(buildHttpError(response, configuredUrl), unknownInventory)
  if (page.url !== configuredUrl) throw coverageError('DSQ Software configured origin returned an unexpected final URL')
  throw coverageError('DSQ Software configured origin responded; employer and India careers inventory require verification')
}

export const createDsqSoftwareScraper = () => ({
  async run(options = {}) {
    const { signal, resolveHosts: overrideResolveHosts } = options
    if (!overrideResolveHosts) return inspectConfiguredOrigin(options)

    try {
      signal?.throwIfAborted()
      const addresses = await overrideResolveHosts(CANDIDATE_FIRST_PARTY_HOSTS)
      signal?.throwIfAborted()
      if (!Array.isArray(addresses) || addresses.some(value => typeof value !== 'string' || !isIP(value))) {
        throw new Error('DSQ Software DNS result contract changed; native address model unavailable')
      }
      if (hasResolvableFirstPartyHost(addresses)) {
        throw new Error(
          'DSQ Software verified unresolved first-party surface changed; the first-party hosts now resolve and the official careers surface must be re-verified before trusting []',
        )
      }
      throw dnsUnavailable(undefined, 'DSQ Software configured DNS surfaces are unavailable; employer vacancy inventory is unknown')
    } finally { signal?.throwIfAborted() }
  },
})

export const run = async (options = {}) => createDsqSoftwareScraper().run(options)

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
