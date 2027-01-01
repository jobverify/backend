import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const KLOOK_CATALOG = {
  source: 'klook',
  companyName: 'Klook',
  officialBrandName: 'Klook',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'klook/jobs.json',
  companyCareerPage: 'https://www.klook.com/careers/',
  jobsBoardUrl: 'https://hire-r1.mokahr.com/social-recruitment/klookcareers/100000176#/jobs',
  jobsSearchUrl: 'https://www.klookcareers.com/jobs/search?page=1',
  companyDomain: 'klook.com',
  atsPlatform: 'moka-public-recruitment',
  countryFilter: 'India',
  paginationStrategy: 'paired-public-Moka-pages-and-worksite-facets',
  extractionStrategy: 'official-careers-to-Moka-public-site+paired-worksite-enumeration+India-role-detail-verification',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  zeroResultPolicy: 'evidence-required',
  verifiedInventoryStatus: 'verified-empty',
  verifiedIndiaJobCount: 0,
  verifiedPublicJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T01:13:53.594Z',
  latestPublicInventoryCheck: {
    observedAt: '2026-12-30T01:13:53.594Z',
    publishedRecords: 107,
    openPostings: 104,
    indiaJobs: 0,
  },
  verifiedSurfaceSummary:
    'Klook’s corporate careers page links to its public Moka recruitment board. Two full listings matched the public worksite counts. The board showed 107 records, including 104 open postings and no open India posting.',
}

export default KLOOK_CATALOG
