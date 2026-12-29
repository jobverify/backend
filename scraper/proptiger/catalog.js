import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROPTIGER_CATALOG = {
  source: 'proptiger',
  companyName: 'PropTiger',
  officialBrandName: 'PropTiger',
  adapter: 'script',
  homepageUrl: 'https://www.proptiger.com/',
  companyCareerPage: 'https://www.proptiger.com/careers',
  aboutPageUrl: 'https://www.proptiger.com/aboutus',
  companyDomain: 'proptiger.com',
  atsPlatform: 'official-current-careers-empty-model-general-intake-unqualified',
  countryFilter: 'India',
  paginationStrategy: 'paired-careers-page-and-declared-programmes',
  extractionStrategy: 'reviewed-native-openings-and-general-intake',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  officialReachOutFormAction: 'https://www.proptiger.com/api/careers?type=right-opportunity',
  verifiedOn: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedInventoryStatus: 'discovery-only',
  lastPublisherReviewOn: '2026-12-29',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  authoritativeCurrentPublication: true,
  verifiedSurfaceSummary:
    'On December 29, 2026 the official PropTiger Careers page displayed There are currently no jobs available and the native configured openings model was empty. The page declared 14 reviewed programmes and one general intake form. The department and location choices are candidate preferences. Wider India and company vacancy totals remain unknown and lifecycle cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
}

export default PROPTIGER_CATALOG
