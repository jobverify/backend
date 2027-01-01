import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const provider = {
  source: 'marquistechnologies',
  companyName: 'Marquis Technologies',
  officialBrandName: 'Marquistech',
  adapter: 'script',
  homepageUrl: 'https://www.marquistech.com/',
  companyCareerPage: 'https://www.marquistech.com/job-openings/',
  atsPlatform: 'first-party-wordpress-job-openings',
  countryFilter: 'India',
  paginationStrategy: 'paired-first-party-rosters-with-reviewed-AWSM-load-more',
  extractionStrategy:
    'employer-linked-wordpress-openings+native-worksite-and-role-detail-reconciliation',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'marquistech.com',
  backfillMode: 'live-parser',
  zeroResultPolicy: 'evidence-required',
  verifiedInventoryStatus: 'complete-inventory',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T02:31:32.947Z',
  latestPublicInventoryCheck: {
    observedAt: '2026-12-30T02:31:32.947Z',
    publishedRecords: 14,
    verifiedIndiaRoles: 6,
    verifiedForeignRoles: 8,
    publishableIndiaRoles: 3,
  },
  verifiedSurfaceSummary:
    'Marquistech’s job-openings and application-list pages agree on the first page. The employer’s public continuation brings the roster to 14 postings. The reconciled role pages identify six India postings and eight foreign postings. Three India postings pass the publication filters.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: path.resolve(currentDir, 'jobs.json'),
}

export default provider
