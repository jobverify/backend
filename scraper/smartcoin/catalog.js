import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On January 1, 2027, the official Olyv careers handoff, public board and embedded roster reconciled 40 postings. Employer details confirmed 38 India postings with published offices, cities and complete descriptions. Twelve passed the publication checks. Two postings omit their worksite, leaving India inventory coverage incomplete.'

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
  verifiedOn: '2027-01-01',
  verifiedAt: '2027-01-01T14:39:55.964Z',
  latestPublicInventoryCheck: {
    observedAt: '2027-01-01T14:39:55.964Z',
    publishedRecords: 40,
    verifiedIndiaRoles: 38,
    unresolvedWorksiteCount: 2,
  },
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'smartcoin/jobs.json',
  modulePath: path.join(currentDir, 'script.js'),
}

export default SMARTCOIN_CATALOG
