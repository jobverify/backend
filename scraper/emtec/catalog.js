import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const EMTEC_CATALOG = {
  source: 'emtec',
  companyName: 'Emtec',
  officialBrandName: 'Bridgenext',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  companyCareerPage: 'https://www.bridgenext.com/company/careers/',
  companyDomain: 'emtecinc.com',
  indiaJobsBoardUrl: 'https://indcareers-bridgenext.icims.com/jobs/search?hashed=-435827062',
  atsPlatform: 'first-party-declared-india-icims',
  countryFilter: 'India',
  paginationStrategy: 'declared-india-search-handoff',
  extractionStrategy: 'verified-bridgenext-publisher-and-region-specific-icims-link',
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
    'Bridgenext publishes a dedicated India openings link for its hiring board. Its India iCIMS hostname did not resolve during the December 30, 2026 check. The vacancy count is unverified.',
}

export default EMTEC_CATALOG
