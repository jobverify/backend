export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026 opening and closing reads matched the https://www.airtelxlabs.com/ branded frame, the exact registered https://www.airtel.in/careers/airtelxlabs/ HTTP 301, and the generic Airtel careers shell at https://careers.airtel.com/. The verified route establishes Airtel parent publishing scope. Airtel X Labs-specific vacancy totals remain unknown and lifecycle cleanup is disabled.'

export const AIRTEL_X_LABS_CATALOG = {
  source: 'airtelxlabs',
  companyName: 'Airtel X Labs',
  officialBrandName: 'Airtel X Labs',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  modulePath: '../../scraper/airtelxlabs/script.js',
  brandedHomepageUrl: 'https://www.airtelxlabs.com/',
  companyCareerPage: 'https://www.airtel.in/careers/airtelxlabs/',
  parentCareersPage: 'https://careers.airtel.com/',
  companyDomain: 'airtelxlabs.com',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'reconciled-branded-frameset-and-declared-careers-route',
  extractionStrategy: 'exact-airtel-x-labs-frameset-and-parent-careers-scope-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default AIRTEL_X_LABS_CATALOG

