import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const I2C_INDIA_CATALOG = {
  source: 'i2cindia',
  companyName: 'i2c India',
  officialBrandName: 'i2c',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  companyCareerPage: 'https://careers.i2cinc.com/careers/',
  officialCareersLandingUrl: 'https://www.i2cinc.com/who-we-are/supercharge-your-career/',
  officialJobsListUrl: 'https://careers.i2cinc.com/careers/',
  listingApiUrl: 'https://careers.i2cinc.com/ajax.php',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'first-party-public-jobs-pager-with-two-reconciled-snapshots',
  extractionStrategy: 'official-careers-link+counted-public-roster+explicit-country-on-each-posting',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'i2cinc.com',
  zeroResultPolicy: 'coverage-gap',
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-07-16',
  verifiedSurfaceSummary:
    'On December 30, 2026 the official i2c careers landing page https://www.i2cinc.com/who-we-are/supercharge-your-career/ and the public jobs list https://careers.i2cinc.com/careers/ returned HTTP 403. The July 16 observation of 89 open positions and only United States and Pakistan location filters is historical. The scraper now requires two matching reads of the full public roster with a verified country for each posting before recording zero India postings.',
  dryRunFile: 'i2cindia/jobs.json',
}

export default I2C_INDIA_CATALOG
