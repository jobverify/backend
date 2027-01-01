import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const OYO_CATALOG = {
  source: 'oyo',
  companyName: 'OYO',
  officialBrandName: 'OYO',
  adapter: 'script',
  homepageUrl: 'https://www.oyorooms.com/',
  companyCareerPage: 'https://www.oyorooms.com/careers',
  officialCareersPageUrl: 'https://www.oyorooms.com/careers',
  linkedinCareersUrl: 'https://www.linkedin.com/company/oyo-rooms/jobs/',
  companyDomain: 'oyorooms.com',
  atsPlatform: 'linkedin-employer-public-board',
  countryFilter: 'India',
  paginationStrategy: 'declared-linkedin-group-search-observations',
  extractionStrategy: 'verified-oyo-homepage+linkedin-employer-profile+scoped-listing-observations',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: null,
  lastPublisherReviewOn: '2026-12-30',
  verifiedInventoryStatus: 'discovery-only',
  zeroResultPolicy: 'discovery-only',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'On December 30, 2026, the OYO homepage’s Teams / Careers link led to the verified LinkedIn employer profile. Its declared jobs search covers 21 company accounts and returned HTTP 429. The company and India vacancy counts are unknown.',
  dryRunFile: 'oyo/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default OYO_CATALOG
