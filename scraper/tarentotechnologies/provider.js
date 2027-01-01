export const provider = {
  source: 'tarentotechnologies',
  companyName: 'Tarento Technologies',
  officialBrandName: 'Tarento',
  adapter: 'script',
  modulePath: '../../scraper/tarentotechnologies/script.js',
  homepageUrl: 'https://www.tarento.com/',
  companyCareerPage: 'https://www.tarento.com/careers/',
  atsPlatform: 'first-party-keka-careers-feed',
  countryFilter: 'India',
  paginationStrategy: 'reconciled-publisher-feed-and-public-keka-board',
  extractionStrategy: 'employer-linked-keka-board-and-matched-public-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'tarento.com',
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T07:41:16.249Z',
  verifiedSurfaceSummary:
    'The employer links to a complete public Keka board with 33 verified India roles, including eight beyond the company careers page. Campus hiring uses a separate intake and broader company coverage remains unverified.',
  dryRunFile: 'tarentotechnologies/jobs.json',
}

export default provider

