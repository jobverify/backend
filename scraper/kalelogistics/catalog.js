export const KALE_LOGISTICS_CATALOG = {
  source: 'kalelogistics',
  companyName: 'Kale Logistics',
  officialBrandName: 'Kalé Logistics Solutions',
  adapter: 'script',
  modulePath: '../../scraper/kalelogistics/script.js',
  dryRunFile: 'kalelogistics/jobs.json',
  homepageUrl: 'https://www.kalelogistics.com/',
  companyCareerPage: 'https://www.kalelogistics.com/careers',
  officialCareersHandoffUrl: 'https://kale.darwinbox.in/ms/candidatev2/main/careers/home',
  darwinboxOrigin: 'https://kale.darwinbox.in',
  darwinboxCompanyId: 'main',
  atsPlatform: 'darwinbox',
  countryFilter: 'India',
  paginationStrategy: 'bounded-official-handoff',
  extractionStrategy: 'verified-official-handoff+terminal-native-response',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'kalelogistics.com',
  verifiedOn: '2026-12-29',
  verifiedInventoryStatus: 'coverage-gap',
  verifiedPublicPostingCount: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The current first-party Careers page https://www.kalelogistics.com/careers links View Opportunities to https://kale.darwinbox.in/ms/candidatev2/main/careers/home. The captured board returned HTTP 200 with an access-challenge script. Current India and company vacancy totals remain unknown and cleanup is disabled.',
}

export default KALE_LOGISTICS_CATALOG

