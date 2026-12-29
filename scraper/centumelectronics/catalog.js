const HISTORICAL_VERIFIED_SURFACE_SUMMARY =
  'On July 14, 2026, the first-party homepage linked India careers to http://careers.centumelectronics.com/, but that host did not resolve publicly and the obvious main-domain careers routes returned 404.'

export const CENTUM_ELECTRONICS_CATALOG = Object.freeze({
  source: 'centumelectronics',
  companyName: 'Centum Electronics',
  companyCareerPage: 'https://www.centumelectronics.com/',
  companyDomain: 'centumelectronics.com',
  adapter: 'script',
  atsPlatform: 'official-homepage-with-http-india-careers-handoff',
  countryFilter: 'India',
  paginationStrategy: 'registered-official-homepage-only',
  extractionStrategy: 'verified-centum-employer-and-http-india-handoff-coverage-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-07-14',
  lastPublisherReviewOn: '2026-12-29',
  authoritativeCurrentPublication: true,
  observedOfficialLegalName: 'Centum Electronics Limited',
  observedIndiaCareersHandoffUrl: 'http://careers.centumelectronics.com/',
  observedIndiaCareersDnsStatus: 'ENOTFOUND',
  verifiedInventoryStatus: 'coverage-gap',
  verifiedIndiaJobCount: null,
  verifiedPublicJobCount: null,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: 'The exact Centum Electronics Limited homepage returns HTTP 200 on validated TLS and declares its own canonical. The current Careers India link declares only http://careers.centumelectronics.com/. A and AAAA lookups both returned ENOTFOUND. India and company vacancy totals remain unknown and lifecycle cleanup is disabled.',
  historicalVerifiedSurfaceSummary: HISTORICAL_VERIFIED_SURFACE_SUMMARY,
  modulePath: 'scraper/centumelectronics/script.js',
})

export default CENTUM_ELECTRONICS_CATALOG
