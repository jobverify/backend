import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const TEKFRIDAY_PROCESSING_SOLUTIONS_CATALOG = {
  source: 'tekfridayprocessingsolutions',
  companyName: 'TekFriday Processing Solutions',
  officialBrandName: 'TekFriday',
  adapter: 'script',
  homepageUrl: 'https://www.tekfriday.com/',
  companyCareerPage: 'https://tekfriday.zohorecruit.in/jobs/Careers',
  jobsBoardUrl: 'https://tekfriday.zohorecruit.in/jobs/Careers',
  officialCareersPageUrl: 'https://www.tekfriday.com/careers.html',
  companyDomain: 'tekfriday.com',
  atsPlatform: 'zohorecruit',
  countryFilter: 'India',
  paginationStrategy: 'complete-public-zoho-roster-with-closing-reconciliation',
  extractionStrategy: 'reviewed-zoho-tenant+paired-board-and-api+full-native-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-08-05',
  zeroResultPolicy: 'evidence-required',
  verifiedInventoryStatus: 'complete-inventory',
  runtimeInventoryVerification: true,
  backfillMode: 'live-parser',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  latestPublicInventoryCheck: {
    observedAt: '2026-12-30T10:38:30.674Z',
    publishedRecords: 20,
    inactiveRecords: 1,
    indiaJobs: 19,
    publishableIndiaJobs: 4,
  },
  verifiedSurfaceSummary:
    'The reviewed Zoho tenant confirms the TekFriday employer name and corporate domain. Its public board and API reconciled 20 records, including one filled listing. The scraper verified full details and posted dates for 19 active India roles. The corporate site returned a certificate-chain error during verification.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'tekfridayprocessingsolutions/jobs.json',
}

export default TEKFRIDAY_PROCESSING_SOLUTIONS_CATALOG
