import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 30, 2026, Tokopedia’s own careers page linked to Join Us and its public client declared a jobs request. The page renders zero before the request completes, and the declared endpoint returned HTTP 404. The LinkedIn employer profile and older Darwinbox handoff supplied no verified vacancy inventory.'

export const TOKOPEDIA_CATALOG = {
  source: 'tokopedia',
  companyName: 'Tokopedia',
  officialBrandName: 'Tokopedia',
  adapter: 'script',
  companyCareerPage: 'https://www.tokopedia.com/careers',
  officialCareersReferenceUrl: 'https://www.gotocompany.com/en/news/press/goto-group-fake-job-listings',
  officialCareersHandoffUrl: 'https://www.tokopedia.com/careers/jobs',
  publicListingApiUrl: 'https://api.tokopedia.com/ent-hris//career/job?search=&department=&location=',
  legacyCareersHandoffUrl: 'https://tokopedia.darwinbox.com/ms/candidate/careers',
  officialLinkedInEmployerUrl: 'https://id.linkedin.com/company/pt-tokopedia',
  companyDomain: 'tokopedia.com',
  atsPlatform: 'tokopedia-native-careers',
  countryFilter: 'Indonesia',
  paginationStrategy: 'native-unfiltered-listing-client-side-pagination',
  extractionStrategy: 'first-party-careers+declared-public-listing-request',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: null,
  lastPublisherReviewOn: '2026-12-30',
  verifiedInventoryStatus: 'coverage-gap',
  zeroResultPolicy: 'coverage-gap',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'tokopedia/jobs.json',
  modulePath: path.join(currentDir, 'script.js'),
}

export default TOKOPEDIA_CATALOG
