import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const TRINAMIX_CATALOG = {
  source: 'trinamix',
  companyName: 'TRINAMIX',
  officialBrandName: 'Trinamix',
  adapter: 'script',
  homepageUrl: 'https://www.trinamix.com/',
  companyCareerPage: 'https://careers.trinamix.com/trinamix/',
  companyDomain: 'trinamix.com',
  atsPlatform: 'zwayam',
  countryFilter: 'India',
  paginationStrategy: 'paired-zwayam-public-search-offsets',
  extractionStrategy: 'declared-careers-client-and-owned-role-criteria',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  zeroResultPolicy: 'evidence-required',
  verifiedInventoryStatus: 'complete-inventory',
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T00:17:04.080Z',
  verifiedPublicJobCount: 47,
  verifiedIndiaJobCount: 42,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The official careers client declares a public Zwayam roster. Both live reads reconciled all 47 postings, including 42 India worksites and five US worksites. All 42 India roles had verified native details.',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'trinamix/jobs.json',
}

export default TRINAMIX_CATALOG
