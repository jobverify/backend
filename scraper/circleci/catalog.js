import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const CIRCLECI_CATALOG = {
  source: 'circleci',
  companyName: 'CircleCI',
  officialBrandName: 'CircleCI',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'circleci/jobs.json',
  companyCareerPage: 'https://circleci.com/careers/jobs/',
  companyDomain: 'circleci.com',
  atsPlatform: 'official-circleci-careers-greenhouse',
  countryFilter: 'India',
  paginationStrategy: 'full-native-board-and-corporate-inventory-with-closing-comparison-before-caps',
  extractionStrategy:
    'active-corporate-role-greenhouse-embed+full-native-job-criteria+own-country-proof',
  parser: 'current-company-and-native-ats',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedAt: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedInventoryStatus: 'complete-configured-board',
  sourceScopeComplete: false,
  sourceListingComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'Current CircleCI Careers and Greenhouse responses reconcile all 17 postings and their worksites across both snapshots. The configured board verified zero India vacancies. Wider company totals remain unknown and cleanup is disabled.',
}

export default CIRCLECI_CATALOG
