import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'The official Olyv page at https://www.olyv.co.in/about-us links to https://smartcoin.keka.com/careers. Both December 30 reads of the public board and embedded roster agreed on 40 postings. Employer details confirmed 38 India postings with complete descriptions. Two postings lack worksite information, so India inventory coverage remains partial. Missing or conflicting detail pages are held individually after reconciling the roster.'

export const SMARTCOIN_CATALOG = {
  source: 'smartcoin',
  companyName: 'SmartCoin',
  officialBrandName: 'SmartCoin Financials Pvt. Ltd.',
  adapter: 'script',
  companyCareerPage: 'https://www.olyv.co.in/about-us',
  officialCareersPageUrl: 'https://www.olyv.co.in/about-us',
  officialCareersHandoffUrl: 'https://smartcoin.keka.com/careers',
  companyDomain: 'olyv.co.in',
  atsPlatform: 'keka-embed-api',
  countryFilter: 'India',
  paginationStrategy: 'paired-public-Keka-board-and-embedded-rosters',
  extractionStrategy: 'verified-first-party-handoff+Keka-role-detail-and-worksite-verification',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  backfillMode: 'live-parser',
  zeroResultPolicy: 'coverage-gap',
  verifiedInventoryStatus: 'coverage-gap',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T13:06:03.920Z',
  latestPublicInventoryCheck: {
    observedAt: '2026-12-30T13:06:03.920Z',
    publishedRecords: 40,
    verifiedIndiaRoles: 38,
    unresolvedWorksiteCount: 2,
  },
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'smartcoin/jobs.json',
  modulePath: path.join(currentDir, 'script.js'),
}

export default SMARTCOIN_CATALOG
