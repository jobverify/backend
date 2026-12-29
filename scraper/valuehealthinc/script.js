import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { hasDomainParkingLander } from '../../scraper-support/utils/domainParking.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'valuehealthinc'
export const COMPANY = 'Value Health Inc.'
export const VERIFIED_AT = '2026-07-13'
export const HOMEPAGE_URL = 'https://valuehealth.com/'
export const LANDER_URL = 'https://valuehealth.com/lander'
export const SITEMAP_URL = 'https://valuehealth.com/sitemap.xml'
export const CHECKED_ROUTE_URLS = [
  'https://valuehealth.com/careers',
  'https://valuehealth.com/jobs',
]

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcurrent openings\b/i,
  /\bopen positions?\b/i,
  /\bjob openings?\b/i,
  /\bapply now\b/i,
  /\bjoin our team\b/i,
  /\bjob description\b/i,
  /\bview jobs\b/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /recruitcrm/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/\s+/g, ' ')
  .trim()

const defaultFetchPage = async (url, { signal } = {}) => {
  try {
    return await fetchTextWithRetry(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      label: SOURCE,
      timeoutMs: 15000,
      attempts: 1,
      redirect: 'manual',
      includeResponseMetadata: true,
      signal,
    })
  } catch (error) {
    signal?.throwIfAborted()
    return { status: error?.status ?? 'FETCH_ERROR', url, html: '', errorMessage: String(error?.message ?? error) }
  }
}

export const extractRedirectTarget = (html) => {
  const match = /window\.location\.href\s*=\s*["']([^"']+)["']/i.exec(String(html ?? ''))
  return match?.[1] ?? null
}

export const hasPublicJobsSignal = (html) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasRedirectShellSignal = (html) => {
  const rawHtml = String(html ?? '')

  return /<!DOCTYPE html>/i.test(rawHtml)
    && /window\.onload\s*=\s*function\s*\(\)\s*\{\s*window\.location\.href\s*=\s*["']\/lander["']\s*\}/i.test(rawHtml)
    && !hasPublicJobsSignal(rawHtml)
}

export const hasParkedLanderSignal = html => hasDomainParkingLander(html) && !hasPublicJobsSignal(html)

export const hasKnownSitemapSignal = (xml) => {
  const rawXml = normalizeWhitespace(xml)
  const locMatches = rawXml.match(/<loc>/gi) ?? []

  return /^<\?xml\b/i.test(rawXml)
    && /<urlset\b/i.test(rawXml)
    && locMatches.length === 1
    && /<loc>https:\/\/valuehealth\.com\/lander<\/loc>/i.test(rawXml)
    && !hasPublicJobsSignal(rawXml)
}

const coverageError = (message, status) => Object.assign(Error(message), {
  failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  ...(Number.isInteger(status) ? { status } : {}),
})

export const createValueHealthIncScraper = () => ({
  async run({ fetchPage = defaultFetchPage, signal } = {}) {
    const homepage = await fetchPage(HOMEPAGE_URL, { signal })
    if (homepage.status !== 200 || homepage.url !== HOMEPAGE_URL
      || !hasRedirectShellSignal(homepage.html) || extractRedirectTarget(homepage.html) !== '/lander') {
      throw coverageError('Value Health Inc. verified redirect shell no longer matches the known first-party surface', homepage.status)
    }

    const lander = await fetchPage(LANDER_URL, { signal })
    if (lander.status !== 200 || lander.url !== LANDER_URL || !hasParkedLanderSignal(lander.html)) {
      throw coverageError('Value Health Inc. verified parked lander surface changed or now exposes public jobs', lander.status)
    }

    return attachInventoryEvidence([], { status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: false,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 2, reportedTotal: null,
      indiaFacetCount: null, verifiedAt: new Date().toISOString(), reason: 'value-health-confirmed-parked-domain' })
  },
})

export const run = async (options = {}) => createValueHealthIncScraper().run(options)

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
