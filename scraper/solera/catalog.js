import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOLERA_CATALOG = {
  source: 'solera',
  companyName: 'Solera',
  officialBrandName: 'Solera',
  adapter: 'script',
  homepageUrl: 'https://www.solera.com/',
  companyCareerPage: 'https://www.solera.com/careers/',
  workdayTenantUrl: 'https://solera.wd5.myworkdayjobs.com/Global_Career_Site',
  companyDomain: 'solera.com',
  atsPlatform: 'first-party-declared-workday-native',
  countryFilter: 'India',
  paginationStrategy: 'paired-native-global-workday-pagination',
  extractionStrategy: 'declared-workday-board-and-reconciled-india-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedInventoryStatus: 'coverage-gap',
  zeroResultPolicy: 'coverage-gap',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  lastPublisherReviewOn: '2026-12-30',
  verifiedSurfaceSummary:
    "Solera's careers page links to its global Workday board. The board returned HTTP 429 during the December 30, 2026 check. The current public vacancy count remains unverified.",
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default SOLERA_CATALOG
