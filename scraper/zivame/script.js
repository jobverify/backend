import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'zivame'
export const COMPANY = 'Zivame'
export const VERIFIED_ON = '2026-12-29'
export const HOMEPAGE_URL = 'https://www.zivame.com/'
export const CAREERS_URL = 'https://www.zivame.com/careers'
export const LEGACY_CAREERS_URL = 'https://careers.zivame.com/'

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /\bcurrent openings\b/i,
  /\bopen roles\b/i,
  /\bopen positions\b/i,
  /\bjob openings\b/i,
  /\bjob category\b/i,
  /\bjob type\b/i,
  /\bjob location\b/i,
  /\bapply now\b/i,
  /\bclick here to apply\b/i,
  /\bview jobs\b/i,
  /\/job-openings\//i,
]

const DNS_RESOLUTION_FAILURE_PATTERNS = [
  /\bgetaddrinfo\s+enotfound\b/i,
  /\benotfound\b/i,
  /\bthe remote name could not be resolved\b/i,
  /\bname or service not known\b/i,
  /\bnxdomain\b/i,
]

const decodeEntities = (value = '') =>
  String(value)
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")
    .replace(/&#8211;|&ndash;/gi, '-')
    .replace(/&#8212;|&mdash;/gi, '-')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = decodeEntities(String(value))
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value = '') =>
  normalizeWhitespace(
    decodeEntities(String(value))
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/ul|\/ol)\b[^>]*>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '\n')
      .replace(/<p\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )

export const hasPublicJobsSignal = (html = '') =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasDnsResolutionFailure = (value = '') =>
  DNS_RESOLUTION_FAILURE_PATTERNS.some((pattern) => pattern.test(String(value ?? '')))

export const hasCloudflareChallengeSignal = (html = '') => {
  const page = String(html ?? '')
  const text = stripTags(page) || ''

  return /<title>\s*Just a moment\.\.\.\s*<\/title>/i.test(page)
    && /cloudflare/i.test(page)
    && (
      text.includes('Please enable cookies')
      || /cdn-cgi\/challenge-platform/i.test(page)
      || /challenges\.cloudflare\.com/i.test(page)
    )
}

export const hasOfficialHomepageSignal = (html = '') => {
  const page = String(html ?? '')
  const text = stripTags(page) || ''

  return /<title[^>]*>\s*Zivame\s*<\/title>/i.test(page)
    && text.includes('Brands on Zivame')
    && text.includes('Track/Return Order')
    && text.includes('Own a Franchise')
    && text.includes('Find Your Fit')
    && /href=["'](?:https:\/\/www\.zivame\.com)?\/careers["']/i.test(page)
}

export const isBlockedCareersRoute = (page = {}) =>
  Number(page.status) === 403
  && hasCloudflareChallengeSignal(page.html)

export const isBlockedHomepageRoute = (page = {}) =>
  Number(page.status) === 403
  && hasCloudflareChallengeSignal(page.html)

export const isUnavailableLegacyCareersHost = (page = {}) =>
  String(page.status) === 'ERROR'
  && hasDnsResolutionFailure(page.errorMessage)

const fail = (message, fields) => firstPartyFailure(SOURCE, message, {
  sourceScopeComplete: false, failureKind: 'coverage_gap', ...fields,
})

function adaptPageCallback(fetchPage) {
  return async (url, init) => {
    const page = await fetchPage(url, init)
    const status = Number(page?.status)
    if (!Number.isInteger(status) || status < 200 || status > 599) {
      throw fail('Injected publisher transport failed', { failureKind: 'network_or_timeout' })
    }
    const headers = new Headers(page.headers)
    if (!headers.has('content-type')) headers.set('content-type', 'text/html')
    const readable = status === 200 && !isHttpAccessChallenge({ headers })
    const response = new Response(readable ? page.body ?? page.html ?? null : null,
      { status, headers })
    Object.defineProperty(response, 'url', { value: page.finalUrl ?? page.url })
    return response
  }
}

function requireReadable(page) {
  if (!hasCloudflareChallengeSignal(page.body)) return
  throw fail('Public publisher returned an access challenge', { httpStatus: page.status, responseUrl: page.url,
    accessChallenge: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
}

export const createZivameScraper = () => ({
  async run(options = {}) {
    const legacyCallback = !options.fetchImpl && typeof options.fetchPage === 'function'
    const reader = createCurrentNativeReader(legacyCallback ? { ...options, fetchImpl: adaptPageCallback(options.fetchPage) } : options, {
      source: SOURCE,
      admitted: [[HOMEPAGE_URL, 'html'], [CAREERS_URL, 'html']],
    })
    const audit = () => ({
      source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      originalResponses: reader.stats().receipts.map(({ requestedUrl, finalUrl, status, bodyComplete, bytes, sha256 }) =>
        ({ requestedUrl, finalUrl, status, bodyComplete, bytes, sha256 })),
      ...(legacyCallback ? { legacyCallbackMetadataUnverified: true } : {}),
    })
    try {
      const homepage = await reader.read(HOMEPAGE_URL)
      requireReadable(homepage)
      const doc = readNativeDocument(homepage.body)
      if (!hasOfficialHomepageSignal(homepage.body) || !doc.nodes(node => node.tag === 'a'
        && ['/careers', CAREERS_URL].includes(node.attrs.href) && /^Careers$/i.test(doc.text(node))).length) {
        throw fail('Homepage no longer matches the verified official recruiting declaration')
      }
      if (hasPublicJobsSignal(homepage.body)) throw fail('Homepage now appears to expose public jobs')
      const careers = await reader.read(CAREERS_URL)
      requireReadable(careers)
      if (hasPublicJobsSignal(careers.body)) throw fail('Official careers route now appears to expose public jobs')
      const jobs = attachInventoryEvidence([], {
        status: 'coverage-gap', surface: CAREERS_URL, firstParty: !legacyCallback, listingComplete: false,
        lifecycleCleanupAllowed: false, pagesFetched: 2, verifiedAt: new Date().toISOString(),
        reason: 'public-careers-response-without-verified-vacancy-inventory',
      })
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit(), configurable: true })
      return jobs
    } catch (error) {
      options.signal?.throwIfAborted()
      if (error && typeof error === 'object' && Object.isExtensible(error)) {
        Object.defineProperty(error, 'nativeCollectionEvidence', { value: audit(), configurable: true })
      }
      throw error
    } finally {
      reader.close()
    }
  },
})

export const run = async (options = {}) => createZivameScraper().run(options)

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
