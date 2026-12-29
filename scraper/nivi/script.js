import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { NIVI_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = NIVI_CATALOG.source
export const COMPANY = NIVI_CATALOG.companyName
export const OFFICIAL_BRAND_NAME = NIVI_CATALOG.officialBrandName
export const VERIFIED_ON = NIVI_CATALOG.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = NIVI_CATALOG.verifiedSurfaceSummary
export const HOMEPAGE_URL = NIVI_CATALOG.homepageUrl
export const ABOUT_URL = NIVI_CATALOG.officialAboutUrl
export const CAREERS_URL = NIVI_CATALOG.companyCareerPage
export const CLIENT_BUNDLE_URL = NIVI_CATALOG.clientBundleUrl

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const CURRENT_BUNDLE_ASSET_PATH = '/assets/index-DByv165D.js'
const CURRENT_BUNDLE_SHA256 = '257265e015b403d3836fdcd1c1a3716e4b5d81774ed830e128d1713e09dd7633'
const CURRENT_SHELL_SHA256 = '6eb1b1500ca19ed2c0858bb0497cf32067e46f5f760834e703407ef8bd689b2a'

const PUBLIC_JOB_SIGNAL_PATTERNS = [
  /\bapply now\b/i,
  /\bjobposting\b/i,
  /\brequisition\b/i,
  /\bjob id\b/i,
  /jobs\.lever\.co/i,
  /boards\.greenhouse\.io/i,
  /job-boards(?:\.eu)?\.greenhouse\.io/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const defaultFetchPage = async (url, { signal, exactResponse = false } = {}) => {
  const response = await fetch(url, {
    signal,
    redirect: exactResponse ? 'manual' : 'follow',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  })

  return {
    status: response.status,
    url: response.url,
    headers: { 'cf-mitigated': response.headers.get('cf-mitigated'), 'content-type': response.headers.get('content-type') },
    html: await response.text(),
  }
}

const defaultFetchText = async (url, { signal, exactResponse = false } = {}) => {
  const headers = {
    'User-Agent': USER_AGENT,
    Accept: 'application/javascript,text/javascript,text/plain;q=0.9,*/*;q=0.8',
  }
  if (!exactResponse) return fetchTextWithRetry(url, { headers, label: SOURCE, timeoutMs: 15000, signal })
  const page = await boundedDeclaredPublicGet(url, {
    signal, timeoutMs: 15000, overflowError: new Error('NIVI careers client exceeds its body budget'),
    fetchImpl: (target, options) => fetch(target, { ...options, credentials: 'omit', headers }),
  })
  if (page.status !== 200 || page.url !== url || page.headers['cf-mitigated'] === 'challenge'
    || !/^(?:text|application)\/(?:java|ecma)script(?:\s*;|$)/i.test(page.headers['content-type'])) {
    throw Object.assign(new Error('NIVI current careers client response is unavailable'), {
      status: page.status, abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  return Buffer.from(page.bodyBase64, 'base64').toString('utf8')
}

export const extractBundleAssetPath = (html) => {
  const match = String(html ?? '').match(
    /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']*\/assets\/index-[^"']+\.js)["']/i,
  )

  return match?.[1] ?? null
}

const hasHistoricalHomepageShellSignal = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Nivi:\s*outcomes driven by insight\s*<\/title>/i.test(page)
    && /<meta[^>]+name=["']description["'][^>]+content=["']Nivi is a messaging-first health platform delivering consumer insights, engagement innovation, and health outcomes at scale across emerging markets\./i.test(page)
    && /<meta[^>]+name=["']author["'][^>]+content=["']Nivi Inc\.["']/i.test(page)
    && /<div id=["']root["']><\/div>/i.test(page)
    && extractBundleAssetPath(page) !== null
}

// The three published shells only vary in the event script's context token.
// Preserve all other bytes, including the complete script declarations.
const hasCurrentHomepageShellSignal = html => typeof html === 'string' && createHash('sha256')
  .update(html.replace(/\bdata-context-token="[A-Za-z0-9._-]+"/g, 'data-context-token="context-token"'))
  .digest('hex') === CURRENT_SHELL_SHA256

export const hasOfficialHomepageShellSignal = html => hasCurrentHomepageShellSignal(html) || hasHistoricalHomepageShellSignal(html)

const hasHtmlContentType = page => page.headers?.['content-type'] === undefined
  || /^text\/html(?:\s*;|$)/i.test(page.headers['content-type'])

export const hasVerifiedAboutCtaSignal = (bundleText) => {
  const bundle = normalizeWhitespace(bundleText)

  return /Join Our Team/i.test(bundle)
    && /View Open Positions/i.test(bundle)
    && /to:"\/careers"/i.test(bundle)
}

export const hasVerifiedNoOpenPositionsSignal = (bundleText) => {
  const bundle = normalizeWhitespace(bundleText)

  return /Careers at Nivi/i.test(bundle)
    && /No Open Positions/i.test(bundle)
    && /We don't have any open positions at the moment/i.test(bundle)
    && /Get in Touch/i.test(bundle)
}

export const bundleExposesPublicJobListings = (bundleText) =>
  PUBLIC_JOB_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(bundleText ?? '')))

export const createNiviScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({
    fetchPage = defaultFetchPage,
    fetchText = defaultFetchText,
    signal,
  } = {}) {
    signal?.throwIfAborted()
    const homepage = await fetchPage(HOMEPAGE_URL, { signal })
    signal?.throwIfAborted()
    const currentDeployment = hasCurrentHomepageShellSignal(homepage.html)
    const homepageMatches = currentDeployment ? homepage.url === HOMEPAGE_URL && hasHtmlContentType(homepage)
      : hasHistoricalHomepageShellSignal(homepage.html)

    if (homepage.status !== 200 || homepage.headers?.['cf-mitigated'] === 'challenge' || !homepageMatches) {
      throw Object.assign(new Error('NIVI verified homepage shell no longer matches the official first-party surface'), {
        status: homepage.status, abortRetries: true, lifecycleCleanupAllowed: false,
      })
    }

    const bundleAssetPath = currentDeployment ? CURRENT_BUNDLE_ASSET_PATH : extractBundleAssetPath(homepage.html)
    if (!bundleAssetPath) {
      throw new Error('NIVI homepage shell no longer exposes the verified client bundle')
    }

    const bundleUrl = new URL(bundleAssetPath, HOMEPAGE_URL).toString()
    if (!/^https:\/\/nivi\.io\/assets\/index-[^/]+\.js$/i.test(bundleUrl)) {
      throw new Error('NIVI homepage shell no longer exposes the verified client bundle URL')
    }

    for (const routeUrl of [ABOUT_URL, CAREERS_URL]) {
      const route = await fetchPage(routeUrl, { signal, exactResponse: currentDeployment })
      signal?.throwIfAborted()
      const routeMatches = currentDeployment ? route.url === routeUrl && hasHtmlContentType(route) && hasCurrentHomepageShellSignal(route.html)
        : hasHistoricalHomepageShellSignal(route.html) && extractBundleAssetPath(route.html) === bundleAssetPath
      if (route.status !== 200 || route.headers?.['cf-mitigated'] === 'challenge' || !routeMatches) {
        throw Object.assign(new Error('NIVI verified first-party routes no longer match the known homepage shell'), {
          status: route.status, abortRetries: true, lifecycleCleanupAllowed: false,
        })
      }
    }

    const bundleText = await fetchText(bundleUrl, { signal, exactResponse: currentDeployment })
    signal?.throwIfAborted()

    if (currentDeployment && createHash('sha256').update(bundleText).digest('hex') !== CURRENT_BUNDLE_SHA256) {
      throw new Error('NIVI reviewed current careers client changed')
    }

    if (!hasVerifiedAboutCtaSignal(bundleText) || !hasVerifiedNoOpenPositionsSignal(bundleText)) {
      throw new Error('NIVI client bundle no longer matches the verified no-open-positions careers contract')
    }

    if (bundleExposesPublicJobListings(bundleText)) {
      throw new Error('NIVI client bundle now appears to expose public job listings')
    }

    if (currentDeployment) return attachInventoryEvidence([], {
      status: 'verified-empty', surface: CAREERS_URL, firstParty: true, listingComplete: true,
      lifecycleCleanupAllowed: false, reportedTotal: 0, indiaFacetCount: null, pagesFetched: 1,
      verifiedAt: now(), reason: 'reviewed-nivi-careers-route-publishes-no-open-positions',
    })
    return []
  },
})

export const run = async (options = {}) => createNiviScraper().run(options)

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
