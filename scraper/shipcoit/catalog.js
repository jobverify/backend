import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SHIPCO_IT_CATALOG = {
  source: 'shipcoit',
  companyName: 'Shipco It',
  officialBrandName: 'Shipco IT',
  adapter: 'script',
  homepageUrl: 'https://www.shipco-it.com/',
  companyCareerPage: 'https://careers.scan-group.com/shipco-it',
  jobsBoardUrl: 'https://careers.scan-group.com/postings.json',
  companyDomain: 'shipco-it.com',
  atsPlatform: 'pinpoint-public-postings',
  countryFilter: 'India',
  paginationStrategy: 'unpaginated-public-feed-with-reconciliation',
  extractionStrategy:
    'official-handoff+pinpoint-division-and-country+verified-public-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-29',
  verifiedAt: '2026-12-29T23:53:15.569Z',
  verifiedPublicJobCount: 11,
  verifiedIndiaJobCount: 10,
  verifiedInventoryStatus: 'complete-inventory',
  verifiedSurfaceSummary:
    'Shipco IT links to its branded Scan-Group Pinpoint careers board. Two reads of the 59-posting group feed matched. Eleven posts belong to the Shipco IT division, including 10 in India. All 10 matched their public role pages, with full job descriptions, original posting dates, and native application links.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default SHIPCO_IT_CATALOG
