import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { withUnverifiedPublicSurface } from '../../scraper-support/utils/unverifiedPublicSurface.js'
import { FRAAZO_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = FRAAZO_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const LANDING_URL = PROVIDER_METADATA.landingUrl
export const WWW_HOMEPAGE_URL = PROVIDER_METADATA.wwwHomepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const WWW_CAREERS_URL = PROVIDER_METADATA.wwwCareerPageUrl
export const JOBS_URL = PROVIDER_METADATA.jobsUrl
export const WWW_JOBS_URL = PROVIDER_METADATA.wwwJobsUrl
export const ROBOTS_URL = PROVIDER_METADATA.robotsUrl
export const WWW_ROBOTS_URL = PROVIDER_METADATA.wwwRobotsUrl
export const SITEMAP_URL = PROVIDER_METADATA.sitemapUrl
export const WWW_SITEMAP_URL = PROVIDER_METADATA.wwwSitemapUrl
export const TIMEOUT_PROBE_URLS = PROVIDER_METADATA.timeoutProbeUrls

export const HOMEPAGE_ROUTE_URLS = [
  HOMEPAGE_URL,
  WWW_HOMEPAGE_URL,
]

export const CAREERS_ROUTE_URLS = [
  CAREERS_URL,
  WWW_CAREERS_URL,
  'https://fraazo.com/career',
  'https://www.fraazo.com/career',
  JOBS_URL,
  WWW_JOBS_URL,
  'https://fraazo.com/join-us',
  'https://www.fraazo.com/join-us',
  'https://fraazo.com/openings',
  'https://www.fraazo.com/openings',
  'https://fraazo.com/work-with-us',
  'https://www.fraazo.com/work-with-us',
]

export const DISCOVERY_ROUTE_URLS = [
  ROBOTS_URL,
  WWW_ROBOTS_URL,
  SITEMAP_URL,
  WWW_SITEMAP_URL,
]

const HOMEPAGE_SHA256 = '6dc9c7fc93bb488bb0520a6c780a8d3c0fb5486a4711aca49b4c53fac7393023'
const LANDING_SHA256 = '2ef8261abea30f7f17a68fe51d24cff053463bcc0f389f395ec01fbc00fc6438'

const normalizeUrl = (value) => {
  try {
    const url = new URL(String(value ?? ''))
    url.hash = ''

    if (url.pathname !== '/') {
      url.pathname = url.pathname.replace(/\/+$/, '')
    }

    return url.toString()
  } catch {
    return String(value ?? '').trim()
  }
}

export const isVerifiedTimeoutResult = (result = {}, requestedUrl = '') => {
  if (result?.ok !== false) {
    return false
  }

  if (normalizeUrl(result?.url ?? requestedUrl) !== normalizeUrl(requestedUrl)) {
    return false
  }

  const errorName = String(result?.errorName ?? '')
  const errorMessage = String(result?.errorMessage ?? '')
  const causeName = String(result?.causeName ?? '')
  const causeMessage = String(result?.causeMessage ?? '')
  const combined = `${errorName} ${errorMessage} ${causeName} ${causeMessage}`.toLowerCase()

  return combined.includes('timeout') || combined.includes('aborted')
}

export const createFraazoScraper = () => ({
  async run({ fetchPage, ...options } = {}) {
    return withUnverifiedPublicSurface({
      source: SOURCE, urls: [HOMEPAGE_URL, LANDING_URL], options, injected: fetchPage,
    }, async ({ read, fail, responses }) => {
      // The reviewed homepage contains the literal same-origin landing declaration.
      for (const [url, label, sha256] of [[HOMEPAGE_URL, 'homepage', HOMEPAGE_SHA256], [LANDING_URL, 'landing page', LANDING_SHA256]]) {
        const page = await read(url)
        if (isHttpAccessChallenge({ headers: new Headers(page.headers) })) {
          throw Object.assign(fail('Fraazo public response reports an access challenge', {
            status: page.status, failureKind: 'blocked_or_access_denied',
          }), { upstreamOutage: true, accessChallenge: true })
        }
        if (responses.at(-1).sha256 !== sha256) {
          throw fail('Fraazo ' + label + ' requires a current publisher review', { failureKind: 'source_identity_unverified' })
        }
      }

      const error = fail('Fraazo configured domain serves a parking page. Vacancy inventory remains unknown', {
        status: 200, failureKind: 'upstream_unavailable',
      })
      error.upstreamOutage = true
      throw error
    })
  },
})

export const run = async (options = {}) => createFraazoScraper().run(options)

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
