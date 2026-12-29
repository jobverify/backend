import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const REDDIT_CATALOG = {
  source: 'reddit',
  companyName: 'Reddit',
  officialBrandName: 'Reddit',
  adapter: 'script',
  companyCareerPage: 'https://redditinc.com/careers',
  officialCareersPageUrl: 'https://redditinc.com/careers',
  greenhouseBoardUrl: 'https://job-boards.greenhouse.io/reddit',
  greenhouseJobsApiUrl: 'https://boards-api.greenhouse.io/v1/boards/reddit/jobs?content=true',
  companyDomain: 'redditinc.com',
  atsPlatform: 'greenhouse',
  countryFilter: 'India',
  paginationStrategy: 'matched-publisher-and-native-jobs-reads',
  extractionStrategy:
    'grouped-official-worksite-cards+declared-country-filter+native-greenhouse-roster',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedSurfaceSummary:
    'The current Careers publisher has 207 country-mapped cards for 167 exact Greenhouse roles. All posted worksite and attached office countries are outside India. Company-wide vacancy totals remain unknown and cleanup is disabled.',
  dryRunFile: 'reddit/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default REDDIT_CATALOG
