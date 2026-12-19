import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const LEENA_AI_CATALOG = {
  source: 'leenaai',
  companyName: 'Leena AI',
  officialBrandName: 'Leena AI',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'leenaai/jobs.json',
  homepageUrl: 'https://leena.ai/',
  companyCareerPage: 'https://leena.ai/careers',
  openRolesTabUrl: 'https://leena.ai/careers?tab=explore-jobs',
  companyDomain: 'leena.ai',
  verifiedPublicJobCount: 3,
  atsPlatform: 'workable-public-detail',
  countryFilter: 'India',
  paginationStrategy: 'employer-declared-complete-feed+all-india-native-details+final-feed-after-closing-details',
  extractionStrategy: 'current-declared-client+reciprocal-account+explicit-native-countries+full-native-criteria+closing-proof',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'Verified on 2026-12-06 that https://leena.ai/careers declares careers-15090a0f10f8bc12.js and its complete public jobs feed. All seven native rows have explicit countries; three India roles have full same-ID Workable criteria, reciprocal Leena AI account identity and matching closing details. Final feed membership is checked after closing details. The configured public inventory is complete; company-wide totals remain null. All three current sales roles are excluded by runner title eligibility, independently of extraction completeness.',
}

export default LEENA_AI_CATALOG
