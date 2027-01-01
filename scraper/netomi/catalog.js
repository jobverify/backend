import {publicLeverMetadata, PUBLIC_LEVER_PROFILES} from '../../scraper-support/native-sources/publicLeverChannels/nativeCareers.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On January 1, 2027, both public Netomi Lever board and feed snapshots agreed on 19 postings. Seven India role pages reconciled with their original descriptions and dates. One role passed the publication filters. The corporate Careers URL redirects to the homepage, leaving employer-wide recruitment and application authority unverified.'

const NETOMI_CATALOG_HISTORICAL = {
  source: 'netomi',
  companyName: 'Netomi',
  officialBrandName: 'Netomi',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'netomi/jobs.json',
  homepageUrl: 'https://www.netomi.com/',
  companyCareerPage: 'https://www.netomi.com/careers',
  companyDomain: 'netomi.com',
  officialLeverBoardUrl: 'https://jobs.lever.co/netomi',
  leverApiUrl: 'https://api.lever.co/v0/postings/netomi?mode=json',
  verifiedPublicJobCount: 0,
  verifiedIndiaJobCount: 0,
  verifiedSampleJobUrl: null,
  atsPlatform: 'lever',
  countryFilter: 'Global',
  paginationStrategy: 'official-careers-validation-plus-lever-api-or-referral-homepage-empty-state',
  extractionStrategy: 'verified-first-party-careers-page+embedded-lever-api+global-lever-postings|verified-referral-homepage-redirect-empty-state',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-08-15',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export const NETOMI_CATALOG = {...publicLeverMetadata(PUBLIC_LEVER_PROFILES.netomi, NETOMI_CATALOG_HISTORICAL),
  modulePath: path.resolve(currentDir, 'nativeText20261115.js'),
  paginationStrategy: 'paired-whole-native-board-full-feed-and-bounded-india-html-pairs',
  extractionStrategy: 'finite-original-raw-entity-own-native-text-data-only-no-own-role-api-visits',
  verificationDisposition: 'own-native-text-data-observations-company-unverified',
  sourceEvidenceScope: 'own-native-text-data-only',
  verifiedOn: '2027-01-01',
  verifiedAt: '2027-01-01T15:00:23.425Z',
  verifiedInventoryStatus: 'coverage-gap',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedSampleJobUrl: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  latestPublicInventoryCheck: {
    observedAt: '2027-01-01T15:00:23.425Z',
    publishedRecords: 19,
    verifiedIndiaRoles: 7,
    publicationEligibleIndiaRoles: 1,
  },
  sourceCorporateBindingQualified: false,
  sourceFormalLegalEntityQualified: false,
  sourceActivationComplete: false,
  sourceRenderedCriteriaComplete: false,
  sourceApplicationQualificationComplete: false,
}

export default NETOMI_CATALOG
