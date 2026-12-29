import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const CALSOFT_CATALOG = {
  source: 'calsoft',
  companyName: 'Calsoft',
  officialBrandName: 'Calsoft',
  adapter: 'script',
  homepageUrl: 'https://www.calsoftinc.com/',
  companyCareerPage: 'https://www.calsoftinc.com/career',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'paired-declared-native-careers-pages',
  extractionStrategy: 'qualify-native-listing-with-publication-status',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'calsoftinc.com',
  verifiedOn: null,
  verifiedAt: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedGlobalJobCount: null,
  verifiedInventoryStatus: 'unverified',
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The first-party careers reader pairs the declared native pages. Publication, employer, country and application authority remain unverified for returned native records.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default CALSOFT_CATALOG
