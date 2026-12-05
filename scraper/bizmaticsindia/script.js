import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'

import { BIZMATICS_INDIA_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = BIZMATICS_INDIA_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const SOLD_DOMAIN_URL = PROVIDER_METADATA.soldDomainUrl
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const UNREACHABLE_ERROR_PATTERN = /UND_ERR_CONNECT_TIMEOUT|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|getaddrinfo|fetch failed|aborted due to timeout|timeout/i

const inventoryUnavailable = (reason, page = {}, cause) => Object.assign(
  new Error(`Bizmatics current publisher unavailable: ${reason}`, { cause }),
  { name: 'BizmaticsCurrentPublisherUnavailableError', source: SOURCE, status: page.status ?? null,
    requestedUrl: page.url ?? null, responseUrl: page.url ?? null,
    failureKind: 'source_inventory_unavailable', softFailure: true, upstreamOutage: false, abortRetries: true,
    sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    companyIndiaTotal: null, companyGlobalTotal: null },
)

const isKnownDomainSaleRedirect = (page, requestedUrl) => {
  if (requestedUrl !== SOLD_DOMAIN_URL || page.url !== requestedUrl || page.status !== 307) return false
  const location = page.headers?.get?.('location')
  if (typeof location !== 'string' || !location) return false
  try {
    const target = new URL(location)
    return target.protocol === 'https:' && target.hostname === 'forsale.godaddy.com' && !target.port
      && !target.username && !target.password && !target.hash && target.pathname === '/forsale/www.bizmatics.com'
  } catch { return false }
}

const requireSuccessfulHttp = (page, url) => {
  if (!Number.isInteger(page?.status) || page.status < 100 || page.status > 599) {
    throw new Error('Bizmatics original HTTP status unavailable')
  }
  if (page.status !== 200 || isHttpAccessChallenge(page)) {
    if (!isHttpAccessChallenge(page) && isKnownDomainSaleRedirect(page, url)) {
      throw inventoryUnavailable('Configured domain hands off to a domain-sale page; employer vacancy inventory is unknown', page)
    }
    throw Object.assign(buildHttpError(page, url), {
      source: SOURCE, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })
  }
}

const defaultFetchPage = async (url, { signal } = {}) => {
  signal?.throwIfAborted()
  const requestSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
    : AbortSignal.timeout(15000)
  try {
    const response = await fetch(url, {
      signal: requestSignal, redirect: 'manual',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    })
    signal?.throwIfAborted()
    try { requireSuccessfulHttp(response, url) }
    catch (error) {
      try { await disposeResponseBody(response, { signal: requestSignal, bestEffort: true }) } catch { /* Preserve primary HTTP/source failure. */ }
      throw error
    }
    return { status: response.status, url: response.url, headers: response.headers, html: await response.text() }
  } finally { signal?.throwIfAborted() }
}

export const isUnreachableError = (error) => {
  const message = String(error?.message ?? error ?? '')
  const causeCode = String(error?.cause?.code ?? '')
  const causeMessage = String(error?.cause?.message ?? '')

  return UNREACHABLE_ERROR_PATTERN.test(message)
    || UNREACHABLE_ERROR_PATTERN.test(causeCode)
    || UNREACHABLE_ERROR_PATTERN.test(causeMessage)
}

export const isUnavailableSurface = (page = {}) =>
  page?.status == null
  && page?.errorKind === 'unreachable'

export const hasRedirectShellSignal = (html = '') => (
  /window\.onload=function\(\)\{window\.location\.href="\/lander"\}/i.test(String(html ?? ''))
)

export const extractRedirectTarget = (html = '') => {
  const match = String(html ?? '').match(/window\.location\.href="([^"]+)"/i)
  return match?.[1] || null
}

export const hasForSaleLanderSignal = (html = '') => (
  /bizmatics\.com is for sale/i.test(String(html ?? ''))
    && /GoDaddy/i.test(String(html ?? ''))
    && /forsale\.godaddy\.com/i.test(String(html ?? ''))
)

export const createBizmaticsIndiaScraper = () => ({
  async run(options = {}) {
    const signal = options.signal
    let surface = HOMEPAGE_URL
    try {
      signal?.throwIfAborted()
      const { fetchPage = defaultFetchPage } = options
      const read = async url => {
        signal?.throwIfAborted()
        surface = url
        let page
        try { page = await fetchPage(url, { signal }) }
        finally { signal?.throwIfAborted() }
        requireSuccessfulHttp(page, url)
        if (page.url !== url) throw new Error('Bizmatics original final URL changed')
        return page
      }
      const homepage = await read(HOMEPAGE_URL)
      if (!hasRedirectShellSignal(homepage.html)) {
        throw new Error('Bizmatics verified homepage shell no longer matches the known public surface')
      }
      const careersPage = await read(CAREERS_URL)
      if (!hasRedirectShellSignal(careersPage.html)) {
        throw new Error('Bizmatics verified careers shell no longer matches the known public surface')
      }
      if (extractRedirectTarget(homepage.html) !== '/lander' || extractRedirectTarget(careersPage.html) !== '/lander') {
        throw new Error('Bizmatics redirect shell no longer points to the verified /lander target')
      }
      const soldDomainPage = await read(SOLD_DOMAIN_URL)
      if (!hasForSaleLanderSignal(soldDomainPage.html)) {
        throw new Error('Bizmatics /lander no longer matches the verified sold-domain page')
      }
      throw inventoryUnavailable('Configured publisher is a sold domain; employer vacancy inventory is unknown', soldDomainPage)
    } catch (error) {
      signal?.throwIfAborted()
      if (isUnreachableError(error)) {
        throw inventoryUnavailable('Configured public publisher could not be reached; employer vacancy inventory is unknown', { url: surface }, error)
      }
      throw error
    } finally { signal?.throwIfAborted() }
  },
})

export const run = async (options = {}) => createBizmaticsIndiaScraper().run(options)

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
