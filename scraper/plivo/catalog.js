import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PLIVO_CATALOG = {
  source: 'plivo',
  companyName: 'Plivo',
  officialBrandName: 'Plivo',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'plivo/jobs.json',
  homepageUrl: 'https://www.plivo.com/',
  companyCareerPage: 'https://www.plivo.com/jobs/',
  companyDomain: 'plivo.com',
  officialLeverBoardUrl: 'https://jobs.lever.co/plivo',
  leverApiUrl: 'https://api.lever.co/v0/postings/plivo?mode=json',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  atsPlatform: 'lever',
  countryFilter: 'Global',
  paginationStrategy: 'official-jobs-shell-validation-plus-lever-api',
  extractionStrategy:
    'verified-first-party-jobs-page+reviewed-jobs-component+exact-declared-lever-feed',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedInventoryStatus: 'coverage-gap',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'Plivo Jobs declares the reviewed Astro JobsPage.DSExquZU.js component. Its exact declared Lever feed and the configured Lever board both returned HTTP 404. The public publisher and account are verified, vacancy totals remain unknown, and cleanup is disabled.',
}

export default PLIVO_CATALOG
