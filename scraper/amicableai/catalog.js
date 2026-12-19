import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AMICABLE_AI_CATALOG = {
  source: 'amicableai',
  companyName: 'Amicable AI',
  officialBrandName: 'amicable',
  adapter: 'script',
  companyCareerPage: 'https://amicable.io/careers',
  companyDomain: 'amicable.io',
  officialHomepageUrl: 'https://amicable.io/',
  officialScreenloopBoardUrl: 'https://app.screenloop.com/careers/amicable',
  officialSpeculativeApplyEmail: 'jobs@amicable.co.uk',
  atsPlatform: 'screenloop-public-careers',
  countryFilter: 'India',
  paginationStrategy:
    'declared-current-jobPosts-complete-array-local-pagination+final-inventory-after-public-details',
  extractionStrategy:
    'current-corporate-handoff+bound-public-components+same-ID-full-criteria+native-countries+closing',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: null,
  verifiedSurfaceSummary:
    'The configured amicable.io homepage and active careers frame declare the Screenloop amicable tenant474 board. Runtime qualifies the current styles, exact public client and script declarations, complete native jobPosts array, same-ID full public criteria, structured posting dates and consistent native countries, then reconciles closing details and final membership. Missing dates stay null. The native employer is amicable; the historical Amicable AI catalog label does not assert a separate legal employer. The private application forms are not requested. Company-wide recruitment absence remains unproved. Lifecycle cleanup is authorized only by a complete current configured-board collection; unknown countries, missing criteria, changed dependencies and samples retain a hold.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default AMICABLE_AI_CATALOG
