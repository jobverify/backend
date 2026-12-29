export const VERIFIED_SURFACE_SUMMARY =
  'The configured Karvy Online publisher at https://www.karvyonline.com/ returned an HTTP 302 redirect to a hosting suspension page. The exact-name and parked-domain findings are historical. Current employer hiring authority and company vacancy totals remain unknown.'

export const KARVY_CATALOG = {
  source: 'karvy',
  companyName: 'Karvy',
  officialBrandName: 'Karvy',
  adapter: 'script',
  modulePath: '../../scraper/karvy/script.js',
  dryRunFile: 'karvy/jobs.json',
  homepageUrl: 'https://www.karvy.com/',
  parkedHomepageUrls: [
    'https://karvy.com/',
    'https://www.karvy.com/',
  ],
  legacyHomepageUrl: 'https://www.karvyonline.com/',
  companyCareerPage: 'https://www.karvyonline.com/join-us/career/',
  companyDomain: 'karvy.com',
  legacyCompanyDomain: 'karvyonline.com',
  atsPlatform: 'official-company-site-unresolved-listing-contract',
  countryFilter: 'India',
  paginationStrategy:
    'verified-karvy-online-publisher-and-declared-surface',
  extractionStrategy:
    'legacy-publisher-authority+hosting-suspension-and-unverified-vacancy-holds',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default KARVY_CATALOG
