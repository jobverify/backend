export const provider = {
  source: 'specindia',
  companyName: 'SPEC INDIA',
  officialBrandName: 'SPEC INDIA',
  adapter: 'script',
  modulePath: '../../scraper/specindia/script.js',
  homepageUrl: 'https://spec-india.com/',
  companyCareerPage: 'https://spec-india.com/about/career',
  handoffBoardUrl: 'https://spec-india.com/current-opening',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'paired-rendered-current-openings-board-observations',
  extractionStrategy: 'verified-employer-careers-handoff+owned-public-opening-records',
  parser: 'native-owned-role-observations',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  currentInventoryStatus: 'coverage-gap',
  normalizationProfile: 'engineering-default',
  companyDomain: 'spec-india.com',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'The current SPEC India careers page declares its first-party Current Openings board. The board shows three Ahmedabad roles whose visible identity and location match their authored native criteria records. Individual publication and application routes remain unverified. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.',
  dryRunFile: 'specindia/jobs.json',
}

export default provider

