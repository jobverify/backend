import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOARD, CAREERS } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const observedAt = '2026-12-30T09:59:53.459Z'

export const IT_CONVERGENCE_CATALOG = {
  source: 'itconvergence',
  companyName: 'IT Convergence',
  officialBrandName: 'IT Convergence',
  adapter: 'script',
  companyCareerPage: CAREERS,
  homepageUrl: 'https://www.itconvergence.com/',
  jobsBoardUrl: BOARD,
  atsPlatform: 'salesforce-sites',
  countryFilter: 'India',
  paginationStrategy: 'reconciled-public-vacancy-table-before-country-filter',
  extractionStrategy: 'reciprocal-career-board+paired-role-specific-details-and-application-links',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'itconvergence.com',
  verifiedOn: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedInventoryStatus: 'complete-inventory',
  backfillMode: 'live-parser',
  zeroResultPolicy: 'evidence-required',
  runtimeInventoryVerification: true,
  boardIdentityVerified: true,
  officialBindingVerifiedAt: observedAt,
  bindingEvidence: { verified: true, checkedAt: observedAt, officialURL: CAREERS, boardURL: BOARD, reciprocalCareerLink: true },
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  latestPublicInventoryCheck: { observedAt, publishedRecords: 8, indiaJobs: 4 },
  verifiedSurfaceSummary:
    'The Salesforce-hosted recruiting board identifies IT Convergence and links to its corporate careers page. Both reads matched eight listings and verified four Hyderabad roles with their own descriptions and application links. Original posting dates remain unverified.',
  dryRunFile: 'itconvergence/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default IT_CONVERGENCE_CATALOG
