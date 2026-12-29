import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const EASTERN_SOFTWARE_SOLUTIONS_PVT_LTD_CATALOG = {
  source: 'easternsoftwaresolutionspvtltd',
  companyName: 'Eastern Software Solutions Pvt. Ltd',
  officialBrandName: 'Eastern Software Solutions Pvt. Ltd.',
  adapter: 'script',
  homepageUrl: 'https://essindia.com/',
  companyCareerPage: 'https://essindia.com/careers',
  nativeListingUrl: 'https://essindia.com/api/careers',
  companyDomain: 'essindia.com',
  atsPlatform: 'official-company-site-job-list',
  countryFilter: 'India',
  paginationStrategy: 'paired-first-party-native-listing-and-role-details',
  extractionStrategy: 'verified-employer-footer-handoff+paired-native-roster+full-role-criteria',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  currentInventoryStatus: 'coverage-gap',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'The former Eastern Software Solutions careers route returned HTTP 404. The canonical employer homepage declares the current careers page and its public native feed. Paired native reads and role pages reconcile four active positions. Pune and Noida provide qualified Indian worksites. The work-mode-only record and the conflicting Chennai, Kerala record remain held. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.',
  dryRunFile: 'easternsoftwaresolutionspvtltd/jobs.json',
  modulePath: path.join(currentDir, 'script.js'),
}

export default EASTERN_SOFTWARE_SOLUTIONS_PVT_LTD_CATALOG
