import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOARD_URL, CAREERS_URL } from './nativeAdp.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const TANGOE_CATALOG = {
  source: 'tangoe',
  companyName: 'Tangoe',
  officialBrandName: 'Tangoe',
  adapter: 'script',
  homepageUrl: 'https://www.tangoe.com/',
  companyCareerPage: CAREERS_URL,
  jobsBoardUrl: BOARD_URL,
  careersVendorHost: 'workforcenow.adp.com',
  companyDomain: 'tangoe.com',
  atsPlatform: 'first-party-declared-adp-career-center',
  countryFilter: 'India',
  paginationStrategy: 'unfiltered-native-start-sequence-and-closing-roster',
  extractionStrategy:
    'company-bound-adp-roster-and-public-requisition-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-30',
  verifiedPublicJobCount: 5,
  verifiedIndiaJobCount: 0,
  verifiedInventoryStatus: 'complete-inventory',
  zeroResultPolicy: 'evidence-required',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'Tangoe’s Search Careers link leads to its public ADP board on workforcenow.adp.com. All five public requisitions and their role details agreed on United States worksites. The configured public board lists zero India openings.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default TANGOE_CATALOG
