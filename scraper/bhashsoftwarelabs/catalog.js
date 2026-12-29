import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const BHASH_SOFTWARE_LABS_CATALOG = {
  source: 'bhashsoftwarelabs',
  companyName: 'Bhash Software Labs',
  officialBrandName: 'Bhash Softwares',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  homepageUrl: 'https://bhashsoftware.com/',
  companyCareerPage: 'https://bhashsoftware.com/careers',
  atsPlatform: 'official-homepage-plus-missing-careers-route',
  countryFilter: 'India',
  paginationStrategy: 'matched-official-homepage-and-configured-careers-route',
  extractionStrategy: 'bounded-current-employer-homepage-and-branded-careers-404',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'bhashsoftware.com',
  dryRunFile: 'bhashsoftwarelabs/jobs.json',
  verifiedOn: '2026-07-17',
  lastPublisherReviewOn: '2026-12-29',
  observedCareersHttpStatus: 404,
  verifiedInventoryStatus: 'coverage-gap',
  verifiedIndiaJobCount: null,
  verifiedPublicJobCount: null,
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    "The current official Bhash Softwares homepage returns HTTP 200 and the exact configured Careers route returns the same employer's branded HTTP 404. The two surfaces leave company and India vacancy totals unknown. Lifecycle cleanup is disabled.",
}

export default BHASH_SOFTWARE_LABS_CATALOG
