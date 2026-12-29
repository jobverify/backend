import { nativeRouteMetadata, NATIVE_ROUTE_PROFILES } from '../../scraper-support/native-sources/declaredGreenhouseRoutes/nativeCareers.js'
export const VERIFIED_SURFACE_SUMMARY =
  'The current PathAI careers renderer declares the public Greenhouse departments feed. Both snapshots reconcile 16 role IDs, native details and public first-party role routes. Several remote worksites remain unresolved. India and company-wide totals remain unknown and lifecycle cleanup is disabled.'

const PATH_AI_CATALOG_BASE = {
  source: 'pathai',
  companyName: 'PathAI',
  adapter: 'script',
  modulePath: '../../scraper/pathai/script.js',
  dryRunFile: 'pathai/jobs.json',
  companyCareerPage: 'https://www.pathai.com/careers',
  greenhouseBoardUrl: 'https://job-boards.greenhouse.io/pathai',
  greenhouseJobsApiUrl: 'https://boards-api.greenhouse.io/v1/boards/pathai/jobs',
  companyDomain: 'pathai.com',
  atsPlatform: 'greenhouse',
  countryFilter: 'India',
  paginationStrategy: 'verified-first-party-careers-page-plus-single-greenhouse-jobs-api',
  extractionStrategy:
    'verified-first-party-careers-page+greenhouse-jobs-api+first-party-detail-url-canonicalization+india-location-filter',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
}

export const PATH_AI_CATALOG = {
  ...nativeRouteMetadata(NATIVE_ROUTE_PROFILES.pathai, PATH_AI_CATALOG_BASE),
  verifiedOn: '2026-12-29',
  verifiedInventoryStatus: 'coverage-gap',
  boardIdentityVerified: true,
  authoritativeCurrentPublication: true,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default PATH_AI_CATALOG

