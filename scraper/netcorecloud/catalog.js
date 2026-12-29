import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'The legacy corporate careers URL redirected to https://netcore.ai/careers, which returned HTTP 403. The configured public Lovable presentation still declares six career categories. The independent public MyNextHire board identified tenant 1127 and reconciled 25 published requisitions with their native details and matching opening and closing snapshots. Native country, corporate delegation, full role criteria, publication dates and application authority remain unqualified. The result records vacancy observations with company totals unknown and lifecycle cleanup disabled.'

export const NETCORE_CLOUD_CATALOG = {
  source: 'netcorecloud',
  companyName: 'Netcore Cloud',
  officialBrandName: 'Netcore Cloud',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'netcorecloud/jobs.json',
  homepageUrl: 'https://netcorecloud.com/',
  companyCareerPage: 'https://netcoreai.mynexthire.com/employer/jobs/careers',
  companyCareersListUrl: 'https://netcorecloud.com/careers-list?job_category=engineering',
  companyDomain: 'netcorecloud.com',
  atsPlatform: 'mynexthire',
  countryFilter: 'India',
  paginationStrategy: 'complete-public-reqlist-and-published-detail-reconciliation',
  extractionStrategy:
    'verified-careers-presentation+tenant-identity+unfiltered-reqlist+all-published-details+stable-count+india-filter',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default NETCORE_CLOUD_CATALOG
