import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const LOCONAV_LINKEDIN_SEARCH = 'https://www.linkedin.com/jobs/search/?f_C=13237476&geoId=92000000'

export const LOCONAV_CATALOG = {
  source: 'loconav',
  companyName: 'Loconav',
  officialBrandName: 'LocoNav',
  adapter: 'script',
  homepageUrl: 'https://loconav.com/',
  companyCareerPage: 'https://loconav.com/career',
  jobsBoardUrl: LOCONAV_LINKEDIN_SEARCH,
  companyDomain: 'loconav.com',
  atsPlatform: 'first-party-careers-page-linkedin-handoff',
  countryFilter: 'India',
  paginationStrategy: 'bounded-declared-employer-search-with-closing-read',
  extractionStrategy: 'first-party-careers-handoff+linkedin-employer-and-role-detail-verification',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-30',
  zeroResultPolicy: 'coverage-gap',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The official LocoNav careers page publishes a See Job Openings link to the company-filtered LinkedIn search. That exact search returned HTTP 429 on December 30, 2026. India and company-wide vacancy totals remain unknown.',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'loconav/jobs.json',
}

export default LOCONAV_CATALOG
