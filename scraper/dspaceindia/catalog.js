export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026, https://www.dspace.com/en/pub/home/career.cfm declared the official Current Positions board at https://www.dspace.com/en/pub/home/career/jobfinder/stellen.cfm and India Careers. The board published 60 rows, including 11 India and Trivandrum listing rows such as Accountant (f/m/d). Their matched JobPosting records report Paderborn, Germany. India Careers confirms the Trivandrum employer and career.tvm@dspace.in. India and company-wide vacancy totals remain unknown.'

export const DSPACE_INDIA_CATALOG = {
  source: 'dspaceindia',
  companyName: 'dSpace India',
  adapter: 'script',
  modulePath: '../../scraper/dspaceindia/script.js',
  companyCareerPage: 'https://www.dspace.com/en/pub/home/career/jobfinder/stellen.cfm',
  officialCareersLandingUrl: 'https://www.dspace.com/en/pub/home/career.cfm',
  indiaCareersUrl: 'https://www.dspace.com/en/pub/home/career/career-india.cfm',
  jobFinderEntryUrl: 'https://www.dspace.com/en/pub/home/career/jobfinder.cfm',
  indiaCountryFilterTerm: 'term-land-9',
  indiaLocationFilterTerm: 'term-ort-1031',
  indiaLocationName: 'Trivandrum',
  applicationEmail: 'career.tvm@dspace.in',
  sampleJobUrl:
    'https://www.dspace.com/en/pub/home/career/jobfinder/stellen.cfm?fuseaction=einzel&jid=38219&t=Accountant%20%28f%2Fm%2Fd%29',
  atsPlatform: 'official-company-site',
  countryFilter: 'India',
  paginationStrategy: 'single-inline-results-data-array',
  extractionStrategy:
    'verified-first-party-careers+inline-results-data+india-listing-filter+matched-jobposting-work-country',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'dspace.com',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  authoritativeCurrentPublication: true,
  observedBoardRows: 60,
  observedIndiaListingRows: 11,
  observedNativeWorkCountryConflicts: 11,
  verifiedInventoryStatus: 'coverage-gap',
  verifiedIndiaJobCount: null,
  verifiedPublicJobCount: null,
  lifecycleCleanupAllowed: false,
}

export default DSPACE_INDIA_CATALOG

