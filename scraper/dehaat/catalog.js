import {nativeGetMetadata} from '../../scraper-support/native-sources/publicNativeGetSources/nativeCareers.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const HISTORICAL_SURFACE_SUMMARY =
  'Verified on Saturday, August 1, 2026 that https://agrevolution.in/ remains the live first-party DeHaat homepage with an Apply Now handoff to https://apply.workable.com/agrevolution/, that https://agrevolution.in/careers is still the live first-party Current Openings page on a newer Next.js shell, and that the public Workable surfaces at https://apply.workable.com/agrevolution/, https://apply.workable.com/agrevolution/jobs.md, and https://apply.workable.com/api/v1/widget/accounts/agrevolution were live and still showed 0 current openings on the verified date.'

const LEGACY_DEHAAT_CATALOG = {
  source: 'dehaat',
  companyName: 'DeHaat',
  officialBrandName: 'DeHaat',
  adapter: 'script',
  homepageUrl: 'https://agrevolution.in/',
  companyCareerPage: 'https://agrevolution.in/careers',
  careersPageUrl: 'https://agrevolution.in/careers',
  workableBoardUrl: 'https://apply.workable.com/agrevolution/',
  jobsFeedUrl: 'https://apply.workable.com/agrevolution/jobs.md',
  widgetApiUrl: 'https://apply.workable.com/api/v1/widget/accounts/agrevolution',
  companyDomain: 'agrevolution.in',
  atsPlatform: 'first-party-handoff-workable',
  countryFilter: 'India',
  paginationStrategy: 'first-party-homepage-handoff-plus-workable-markdown-feed',
  extractionStrategy:
    'verified-first-party-homepage+verified-first-party-careers-page+verified-workable-board+verified-workable-jobs-feed+widget-api-empty-state',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-08-01',
  verifiedSurfaceSummary: HISTORICAL_SURFACE_SUMMARY,
  dryRunFile: 'dehaat/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

const observedAt = '2026-12-30T09:32:20.561Z'
export const DEHAAT_CATALOG = {
  ...nativeGetMetadata('dehaat', LEGACY_DEHAAT_CATALOG),
  zeroResultPolicy: 'evidence-required',
  backfillMode: 'live-parser',
  runtimeInventoryVerification: true,
  verifiedInventoryStatus: 'verified-empty',
  boardIdentityVerified: true,
  officialBindingVerifiedAt: observedAt,
  bindingEvidence: {
    verified: true,
    checkedAt: observedAt,
    officialURL: LEGACY_DEHAAT_CATALOG.homepageUrl,
    matchedLinks: [LEGACY_DEHAAT_CATALOG.workableBoardUrl],
  },
  verificationDisposition: 'registered-public-board-inventory-verified',
  latestPublicInventoryCheck: { observedAt, publishedRecords: 0, indiaJobs: 0 },
  paginationStrategy: 'paired-workable-widget-and-markdown-rosters',
  extractionStrategy: 'first-party-hiring-handoff+owned-posting-worksites-and-public-role-details',
  verifiedSurfaceSummary: 'The DeHaat homepage hiring carousel declares the public Workable board. The linked board and account matched, and two complete widget and Markdown roster reads showed zero published postings on this board.',
}
export const VERIFIED_SURFACE_SUMMARY = DEHAAT_CATALOG.verifiedSurfaceSummary

export default DEHAAT_CATALOG
