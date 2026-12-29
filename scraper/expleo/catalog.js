import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const EXPLEO_CATALOG = {
  source: 'expleo',
  companyName: 'Expleo',
  officialBrandName: 'Expleo',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  companyCareerPage: 'https://careers.expleo.com/en/',
  indiaJobsRootUrl: 'https://expleo-jobs-in-en.icims.com/',
  indiaJobsSearchWrapperUrl: 'https://expleo-jobs-in-en.icims.com/jobs/search?hashed=-435712793',
  indiaJobsSearchIframeUrl: 'https://expleo-jobs-in-en.icims.com/jobs/search?hashed=-435712793&in_iframe=1',
  officialJobDetailExampleUrl: 'https://expleo-jobs-in-en.icims.com/jobs/54246/cae-modeller/job',
  atsPlatform: 'oracle',
  countryFilter: 'India',
  paginationStrategy: 'oracle-native-india-query',
  extractionStrategy:
    'verified-first-party-careers-page+verified-oracle-india-listing-and-detail',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'expleo.com',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'The current Expleo careers page at https://careers.expleo.com/en/ links to its Oracle Candidate Experience board. The native India query and role detail data are scoped to that board. Company-wide totals remain unknown.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default EXPLEO_CATALOG
