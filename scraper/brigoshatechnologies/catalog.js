import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const BRIGOSHA_TECHNOLOGIES_CATALOG = {
  source: 'brigoshatechnologies',
  companyName: 'Brigosha Technologies',
  officialBrandName: 'brigosha Technologies',
  adapter: 'script',
  companyCareerPage: 'https://www.brigosha.com/join-us/',
  officialCareersPageUrl: 'https://www.brigosha.com/join-us/',
  officialCareersHandoffUrl: 'https://login.brigosha.com/',
  jobsBoardUrl: 'https://loginv2.brigosha.com/hiring-poc/allJobs?page=1&limit=30',
  companyDomain: 'brigosha.com',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'counted-native-pages-with-closing-reconciliation',
  extractionStrategy: 'first-party-vacancy-records-with-typed-worksites-and-native-description-pdfs',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-08-01',
  zeroResultPolicy: 'evidence-required',
  verifiedInventoryStatus: 'complete-inventory',
  runtimeInventoryVerification: true,
  backfillMode: 'live-parser',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  latestPublicInventoryCheck: {
    observedAt: '2026-12-30T10:32:51.387Z',
    publishedRecords: 103,
    indiaJobs: 103,
    publishableIndiaJobs: 100,
  },
  verifiedSurfaceSummary:
    'Both reads reconciled four pages and 103 active India postings on the public recruiting board. Each role retains its published PDF description and its official application entry page. Original posting dates are unavailable.',
  dryRunFile: 'brigoshatechnologies/jobs.json',
  modulePath: path.join(currentDir, 'script.js'),
}

export default BRIGOSHA_TECHNOLOGIES_CATALOG
