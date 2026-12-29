export const VERIFIED_SURFACE_SUMMARY =
  'Verified on December 29, 2026 that the Akbar Travels root redirects to its India homepage and the configured careers route redirects to https://www.akbartravels.com/in/careers. The localized careers page publishes general resume instructions with a designation in the subject line. It provides no public vacancy cards, role details, ATS handoff, or India or company-wide vacancy total.'

export const AKBAR_TRAVELS_CATALOG = {
  source: 'akbartravels',
  companyName: 'Akbar Travels',
  adapter: 'script',
  modulePath: '../../scraper/akbartravels/script.js',
  rootUrl: 'https://www.akbartravels.com/',
  homepageUrl: 'https://www.akbartravels.com/in',
  companyCareerPage: 'https://www.akbartravels.com/careers',
  localizedCareersPage: 'https://www.akbartravels.com/in/careers',
  companyDomain: 'akbartravels.com',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'exact-india-homepage-and-careers-redirects',
  extractionStrategy: 'verified-india-publisher-and-resume-intake-observation',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default AKBAR_TRAVELS_CATALOG

