import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { PRAJ_INDUSTRIES_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const REQUEST_TIMEOUT_MS = 10000
const PUBLIC_JOBS_SIGNAL_PATTERN =
  /\b(current openings|open positions|job openings|job postings|open jobs|search jobs|apply|career opportunities)\b/i
const ACCESS_CHALLENGE_PATTERN = /<title[^>]*>\s*(?:just a moment|access denied|attention required)|cf-chl-|sucuri_cloudproxy_js|\/cdn-cgi\/challenge-platform\//i
const ACCESS_STOP_STATUSES = new Set([401, 403, 429, 451])

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const OFFICIAL_CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const DARWINBOX_HANDOFF_URL = PROVIDER_METADATA.officialCareersHandoffUrl
export const DARWINBOX_ORIGIN = PROVIDER_METADATA.darwinboxOrigin
export const DARWINBOX_COMPANY_ID = PROVIDER_METADATA.darwinboxCompanyId
export const DARWINBOX_JOBS_URL = PROVIDER_METADATA.darwinboxJobsUrl
export const DARWINBOX_CANDIDATE_CAREERS_URL = PROVIDER_METADATA.darwinboxCandidateCareersUrl
export const DARWINBOX_PUBLIC_HOME_URL = PROVIDER_METADATA.darwinboxPublicHomeUrl
export const DARWINBOX_PUBLIC_ALL_JOBS_URL = PROVIDER_METADATA.darwinboxPublicAllJobsUrl
export const DARWINBOX_LISTING_API_URL = PROVIDER_METADATA.darwinboxListingApiUrl
export const DARWINBOX_SHELL_ROUTE_URLS = [...PROVIDER_METADATA.darwinboxShellRouteUrls]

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

const extractTitle = (html = '') => {
  const match = String(html ?? '').match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return normalizeWhitespace(match?.[1])
}

const isTimeoutError = (error) => {
  if (error?.name === 'AbortError') return true

  const causeCode = String(error?.cause?.code ?? '')
  const causeMessage = String(error?.cause?.message ?? '')
  const message = String(error?.message ?? error ?? '')

  return /UND_ERR_CONNECT_TIMEOUT|ETIMEDOUT/i.test(causeCode)
    || /timed out|timeout|etimedout|connect timeout|und_err_connect_timeout/i.test(causeMessage)
    || /timed out|timeout|etimedout|connect timeout|und_err_connect_timeout/i.test(message)
}

export const extractOfficialDarwinboxUrl = (html = '') => {
  const document = readNativeDocument(html)
  const links = document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string'
    && /^search for job$/i.test(document.text(node)))
  return links.length === 1 ? links[0].attrs.href : null
}

export const hasVerifiedCareersPageSignals = (html = '') => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)

  return extractTitle(page) === 'Careers - Praj Industries'
    && text.includes('prajhumancapitalconnect@praj.net')
    && text.includes('SEARCH FOR JOB')
    && text.includes('Life At Praj')
}

export const hasBlankDarwinboxShellSignal = (html = '') => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page)
  const hasNoPublicJobSignals = !PUBLIC_JOBS_SIGNAL_PATTERN.test(normalized)
  const hasCandidateShellSignals =
    /<!doctype html>/i.test(page)
    && /<title>\s*<\/title>/i.test(page)
    && /<app-root\b/i.test(page)
    && /db-components\.esm\.js/i.test(page)
    && /challenges\.cloudflare\.com\/turnstile/i.test(page)
    && (
      /<base[^>]+href=["']\/ms\/candidatev2\/["']/i.test(page)
      || /<base[^>]+href=["']\/ms\/candidate\/["']/i.test(page)
    )

  const hasMinimalCandidateShellSignals =
    /<!doctype html>/i.test(page)
    && /<title>\s*<\/title>/i.test(page)
    && /<app-root\b/i.test(page)
    && normalized.includes('Please enable Javascript!')

  return hasNoPublicJobSignals && (hasCandidateShellSignals || hasMinimalCandidateShellSignals)
}

export const hasBlockedDarwinboxListingApiSignal = ({ status = 0, body = '', html = '' } = {}) => {
  const text = normalizeWhitespace(body || html).toLowerCase()

  return Number(status) === 403
    && text.includes('attention required!')
    && text.includes('sorry, you have been blocked')
    && text.includes('cloudflare ray id')
}

export const hasUnexpectedPublicJobSurface = (surface = {}) =>
  Number(surface?.status) === 200 && PUBLIC_JOBS_SIGNAL_PATTERN.test(normalizeWhitespace(surface?.html))

export const hasPublicAccessChallenge = (surface = {}) => surface.accessChallenge === true
  || surface.headers?.['cf-mitigated']?.trim().toLowerCase() === 'challenge'
  || surface.headers?.['x-amzn-waf-action']?.trim().toLowerCase() === 'challenge'
  || ACCESS_CHALLENGE_PATTERN.test(surface.html ?? '')

const defaultFetchPage = async (url, { signal, fetchImpl = globalThis.fetch } = {}) => {
  try {
    const response = await boundedDeclaredPublicGet(url, { signal, timeoutMs: REQUEST_TIMEOUT_MS,
      overflowError: Error('Praj Industries public response exceeds its body budget'),
      fetchImpl: (target, init) => fetchImpl(target, {
        ...init, credentials: 'omit', cache: 'no-store', headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      }),
    })
    return {
      status: response.status,
      url,
      finalUrl: response.url,
      headers: response.headers,
      html: Buffer.from(response.bodyBase64, 'base64').toString('utf8'),
      errorKind: null,
    }
  } catch (error) {
    signal?.throwIfAborted()
    return {
      status: null,
      url,
      finalUrl: url,
      html: null,
      errorKind: isTimeoutError(error) ? 'timeout' : 'network',
    }
  }
}

function inventoryHold(surface, { publisherVerified, pagesFetched, timestamp, reason }) {
  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    publisherVerified, surfaceStatus: surface.status, accessChallenge: hasPublicAccessChallenge(surface), reason,
    companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: surface.url,
    firstParty: publisherVerified, pagesFetched, listingComplete: false, lifecycleCleanupAllowed: false,
    verifiedAt: timestamp, reason })
}

const isAccessStop = surface => hasPublicAccessChallenge(surface) || ACCESS_STOP_STATUSES.has(surface.status)

const observedHoldReason = (surface, prefix) => hasPublicAccessChallenge(surface)
  ? `${prefix}-access-challenge-http-${surface.status}`
  : `${prefix}-access-denied-http-${surface.status}`

async function verifyHistoricalSurfaces(readPage, probeListingApi, timestamp) {
  for (const [index, url] of DARWINBOX_SHELL_ROUTE_URLS.entries()) {
    const surface = await readPage(url)
    if (isAccessStop(surface)) {
      return inventoryHold(surface, { publisherVerified: true, pagesFetched: index + 2,
        timestamp, reason: observedHoldReason(surface, 'darwinbox-historical-shell') })
    }
    if (surface.status === 200 && hasBlankDarwinboxShellSignal(surface.html)) continue
    if (hasUnexpectedPublicJobSurface(surface)) {
      throw new Error(`Praj Industries public Darwinbox jobs surface now appears reachable: ${surface.finalUrl || surface.url}`)
    }
    throw new Error(`Praj Industries verified unavailable Darwinbox surface changed materially: ${surface.finalUrl || surface.url}`)
  }
  const result = await probeListingApi(DARWINBOX_LISTING_API_URL)
  if (!hasBlockedDarwinboxListingApiSignal(result)) {
    throw new Error('Praj Industries Darwinbox listing API no longer matches the verified blocked state')
  }
  return inventoryHold({ ...result, url: DARWINBOX_LISTING_API_URL, accessChallenge: true }, {
    publisherVerified: true, pagesFetched: DARWINBOX_SHELL_ROUTE_URLS.length + 2,
    timestamp, reason: 'darwinbox-historical-listing-access-blocked-http-403',
  })
}

export const createPrajIndustriesScraper = () => ({
  async run({ fetchPage = defaultFetchPage, fetchImpl, probeListingApi, signal, now = () => new Date().toISOString() } = {}) {
    const readPage = async url => {
      signal?.throwIfAborted()
      const surface = await fetchPage(url, { signal, fetchImpl })
      signal?.throwIfAborted()
      return { ...surface, url }
    }
    const timestamp = now()
    const careersPage = await readPage(OFFICIAL_CAREERS_URL)
    if (isAccessStop(careersPage)) {
      return inventoryHold(careersPage, { publisherVerified: false, pagesFetched: 1,
        timestamp, reason: observedHoldReason(careersPage, 'praj-careers') })
    }
    if (careersPage.errorKind || careersPage.status !== 200 || careersPage.finalUrl !== OFFICIAL_CAREERS_URL
      || !hasVerifiedCareersPageSignals(careersPage.html)) {
      throw new Error('Praj Industries verified official careers page no longer matches the trusted first-party surface')
    }
    if (extractOfficialDarwinboxUrl(careersPage.html) !== DARWINBOX_HANDOFF_URL) {
      throw new Error('Praj Industries verified Darwinbox handoff changed materially')
    }
    // Historical captures can still be replayed with both explicit fixture readers.
    if (probeListingApi && fetchPage !== defaultFetchPage && !fetchImpl) {
      return verifyHistoricalSurfaces(readPage, probeListingApi, timestamp)
    }

    const portal = await readPage(DARWINBOX_HANDOFF_URL)
    if (isAccessStop(portal)) {
      return inventoryHold(portal, { publisherVerified: true, pagesFetched: 2,
        timestamp, reason: observedHoldReason(portal, 'darwinbox-declared-handoff') })
    }
    if (portal.status === 200 && portal.finalUrl === DARWINBOX_HANDOFF_URL && hasBlankDarwinboxShellSignal(portal.html)) {
      return inventoryHold(portal, { publisherVerified: true, pagesFetched: 2,
        timestamp, reason: 'darwinbox-declared-handoff-shell-without-verifiable-vacancy-inventory' })
    }
    if (hasUnexpectedPublicJobSurface(portal)) {
      throw new Error(`Praj Industries public Darwinbox jobs surface now appears reachable: ${portal.finalUrl || portal.url}`)
    }
    throw new Error(`Praj Industries declared Darwinbox handoff did not provide a verified public inventory: ${portal.finalUrl || portal.url}`)
  },
})

export const run = async (options = {}) => createPrajIndustriesScraper().run(options)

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
