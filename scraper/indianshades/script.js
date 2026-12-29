import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { hasDomainParkingLander, hasMinimalDomainParkingRedirect } from '../../scraper-support/utils/domainParking.js'
import { buildHttpError, composeAbortSignals, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'indianshades'
export const COMPANY = 'Indian Shades'
export const HOMEPAGE_URL = 'http://indianshades.in/'
export const LANDER_URL = 'http://indianshades.in/lander'
const SECURE_LANDER_URL = 'https://indianshades.in/lander'
export const CHECKED_ROUTE_URLS = [
  'http://indianshades.in/careers',
  'http://indianshades.in/career',
  'http://indianshades.in/jobs',
  'http://indianshades.in/join-us',
]

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcareers?\b/i,
  /\bjobs?\b/i,
  /\bopen(?:ing|ings)?\b/i,
  /\bapply now\b/i,
  /\bjoin our team\b/i,
  /boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /workdayjobs/i,
  /myworkdayjobs/i,
]

const defaultFetchPage = async (url, { fetchImpl, signal }) => {
  const response = await fetchImpl(url, {
    method: 'GET', redirect: 'manual', credentials: 'omit',
    signal: composeAbortSignals(signal, AbortSignal.timeout(15000)),
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  })
  if (isHttpAccessChallenge(response) || [401, 403, 405, 406, 407, 429, 451].includes(response.status)) {
    const error = buildHttpError(response, url)
    error.abortRetries = true
    await disposeResponseBody(response, { bestEffort: true })
    throw error
  }
  const pageUrl = response.url || url
  if (response.status >= 300 && response.status < 400) {
    await disposeResponseBody(response, { bestEffort: true })
    return { status: response.status, url: pageUrl, location: response.headers.get('location'), html: '' }
  }
  const html = await response.text()
  if (/<title[^>]*>\s*(?:Just a moment|Access Denied)/i.test(html) && /cf-chl-|challenge-platform|verify you are human/i.test(html)) {
    throw Object.assign(Error('Indian Shades registered publisher presented an access challenge'), {
      abortRetries: true, accessChallenge: true, softFailure: true, failureKind: 'blocked_or_access_denied',
    })
  }
  return {
    status: response.status,
    url: pageUrl,
    html,
  }
}

export const extractRedirectTarget = (html) => {
  const match = /window\.location\.href\s*=\s*["']([^"']+)["']/i.exec(String(html ?? ''))
  return match?.[1] ?? null
}

export const hasRedirectShellSignal = (html) => {
  const rawHtml = String(html ?? '')

  return /<!DOCTYPE html>/i.test(rawHtml)
    && /window\.onload\s*=\s*function\s*\(\)\s*\{\s*window\.location\.href\s*=\s*["']\/lander["']\s*\}/i.test(rawHtml)
    && !/<body[^>]*>[\s\S]*\b(?:careers?|jobs?|openings?)\b/i.test(rawHtml)
}

export const hasParkedLanderSignal = (html) => {
  const rawHtml = String(html ?? '')

  return /window\.LANDER_SYSTEM\s*=\s*["']PW["']/i.test(rawHtml)
    && /window\._trfd\s*=\s*window\._trfd\s*\|\|\s*\[\]/i.test(rawHtml)
    && /parking-lander\/static\/js\//i.test(rawHtml)
    && /parking-lander\/static\/css\//i.test(rawHtml)
    && /img1\.wsimg\.com\/signals\/js\/clients\/scc-c2\/scc-c2\.min\.js/i.test(rawHtml)
    && /<div id=["']root["']><\/div>/i.test(rawHtml)
}

export const hasPublicJobsSignal = (html) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

const currentParkingEvidence = async (readPage, now) => {
  let page = await readPage(LANDER_URL)
  const upgrade = page.status === 301 && page.url === LANDER_URL && page.location === SECURE_LANDER_URL
  if (upgrade) page = await readPage(SECURE_LANDER_URL)
  const expectedLander = upgrade ? SECURE_LANDER_URL : LANDER_URL
  if (page.status !== 200 || page.url !== expectedLander || !hasDomainParkingLander(page.html) || hasPublicJobsSignal(page.html)) {
    throw Error('Indian Shades declared lander no longer matches the verified parking surface')
  }
  return attachInventoryEvidence([], {
    status: 'coverage-gap', surface: expectedLander, firstParty: false, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: upgrade ? 3 : 2, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: now(), reason: 'indianshades-configured-domain-parking',
  })
}

export const createIndianShadesScraper = () => ({
  async run({ fetchPage, fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
    const readPage = fetchPage ?? (url => defaultFetchPage(url, { fetchImpl, signal }))
    const homepage = await readPage(HOMEPAGE_URL)
    if (!fetchPage && homepage.status === 200 && homepage.url === HOMEPAGE_URL && hasMinimalDomainParkingRedirect(homepage.html)) {
      return currentParkingEvidence(readPage, now)
    }

    if (homepage.status !== 200 || !hasRedirectShellSignal(homepage.html) || extractRedirectTarget(homepage.html) !== '/lander') {
      throw new Error('Indian Shades verified redirect shell no longer matches the known first-party surface')
    }

    if (hasPublicJobsSignal(homepage.html)) {
      throw new Error('Indian Shades homepage now exposes a public jobs surface')
    }

    for (const routeUrl of CHECKED_ROUTE_URLS) {
      const routePage = await readPage(routeUrl)

      if (
        routePage.status !== 200
        || !hasRedirectShellSignal(routePage.html)
        || extractRedirectTarget(routePage.html) !== '/lander'
      ) {
        throw new Error(`Indian Shades checked first-party route changed: ${routePage.url || routeUrl}`)
      }

      if (hasPublicJobsSignal(routePage.html)) {
        throw new Error(`Indian Shades checked first-party route now exposes jobs: ${routePage.url || routeUrl}`)
      }
    }

    const lander = await readPage(LANDER_URL)
    if (lander.status !== 200 || !hasParkedLanderSignal(lander.html) || hasPublicJobsSignal(lander.html)) {
      throw new Error('Indian Shades verified parked lander surface changed or now exposes public jobs')
    }

    return []
  },
})

export const run = async (options = {}) => createIndianShadesScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE, { replaceExisting: false })
  }
}
