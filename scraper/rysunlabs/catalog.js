import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const RYSUN_LABS_CATALOG = {
  source: 'rysunlabs',
  companyName: 'Rysun Labs',
  officialBrandName: 'Rysun Labs',
  adapter: 'script',
  homepageUrl: 'https://www.rysun.com/',
  companyCareerPage: 'https://www.rysun.com/current-openings/',
  observedPublicJobsUrl: 'https://www.rysun.com/current-openings/',
  companyDomain: 'rysun.com',
  atsPlatform: 'first-party-wordpress-openings',
  countryFilter: 'India',
  paginationStrategy: 'paired-full-HTML-rosters-with-local-worksite-filter',
  extractionStrategy: 'employer-declared-board+matched-role-cards-and-panels+first-party-worksite-verification',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  backfillMode: 'live-parser',
  zeroResultPolicy: 'evidence-required',
  verifiedInventoryStatus: 'complete-inventory',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T02:01:36.531Z',
  latestPublicInventoryCheck: {
    observedAt: '2026-12-30T02:01:36.531Z',
    publishedRecords: 6,
    verifiedIndiaRoles: 6,
    publishableIndiaRoles: 2,
  },
  verifiedSurfaceSummary: 'The company homepage declares the Current Openings page. Two reads agreed on six India postings with full descriptions, posting dates and application controls. Candidates can select the role on the shared openings page.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default RYSUN_LABS_CATALOG
