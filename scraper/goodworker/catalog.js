import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const GOODWORKER_CATALOG = {
  source: 'goodworker',
  companyName: 'GoodWorker',
  officialBrandName: 'GoodWorker',
  adapter: 'script',
  homepageUrl: 'https://goodworker.in/',
  companyCareerPage: 'https://goodworker.in/careers',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'exact-configured-entries-plus-declared-parking-lander',
  extractionStrategy: 'parked-domain-lander',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'goodworker.in',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026, https://goodworker.in/ and https://goodworker.in/careers served identical HTTP 200 entry pages declaring the same site’s /lander route. The declared document matched the GoDaddy parking template. Current GoodWorker hiring authority and India and company-wide vacancy totals are unknown.',
  firstPartyTimeoutUrls: [
    'https://goodworker.in/',
    'https://goodworker.in/careers',
  ],
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
}

export default GOODWORKER_CATALOG
