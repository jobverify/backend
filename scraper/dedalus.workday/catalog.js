import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const DEDALUS_CATALOG = {
  source: 'dedalus',
  companyName: 'Dedalus',
  officialBrandName: 'Dedalus',
  adapter: 'script',
  companyCareerPage: 'https://www.dedalus.com/global/en/careers/',
  officialJobOffersPageUrl: 'https://www.dedalus.com/global/en/working-at-dedalus/our-job-offers/',
  officialWorkdayBoardUrl: 'https://dedalus.wd3.myworkdayjobs.com/External',
  jobsApiUrl: 'https://dedalus.wd3.myworkdayjobs.com/wday/cxs/dedalus/External/jobs',
  companyDomain: 'dedalus.com',
  atsPlatform: 'workday',
  countryFilter: 'India',
  paginationStrategy: 'unfiltered-workday-pages-with-closing-reconciliation',
  extractionStrategy: 'official-dedalus-careers-handoff-and-native-workday-country-and-role-verification',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'coverage-gap',
  verifiedOn: null,
  verifiedSurfaceSummary: 'The official Dedalus careers and Job Offers pages linked to the External Workday board on December 30, 2026. Workday rate-limited the follow-up. The scraper now reconciles the full public board and verifies native worksites. The current India count remains unverified.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'dedalus.workday/jobs.json',
}

export default DEDALUS_CATALOG
