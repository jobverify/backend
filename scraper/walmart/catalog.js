import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const WALMART_INDIA_PUBLISHER_URL = 'https://corporate.walmart.com/about/international/markets/india'
export const WALMART_INDIA_BOARD_URL = 'https://walmart.wd504.myworkdayjobs.com/WalmartExternal?locationCountry=c4f78be1a8f14da0ab49ce1162348a5e'
export const WALMART_US_RESULTS_URL = 'https://careers.walmart.com/us/en/results'
export const WALMART_LEGACY_SEARCH_API_URL = 'https://careers.walmart.com/api/ai/search-ai/api/v1/combined/hybrid-search'

export const VERIFIED_SURFACE_SUMMARY =
  'Walmart’s India corporate page directly declares the Global Tech India Workday board. On December 29, 2026 the published India-filtered board returned an HTTP 429 access challenge. The separately reviewed U.S. search returned three California suggestions for India. India and company totals remain unknown and lifecycle cleanup is disabled.'

export const WALMART_CATALOG = {
  source: 'walmart',
  companyName: 'Walmart',
  officialBrandName: 'Walmart',
  adapter: 'script',
  homepageUrl: 'https://careers.walmart.com/us/en',
  companyCareerPage: WALMART_INDIA_BOARD_URL,
  officialCareersPageUrl: WALMART_INDIA_BOARD_URL,
  technologyCareersPageUrl: 'https://careers.walmart.com/us/en/home/careers-areas/technology',
  corporateCareersPageUrl: 'https://careers.walmart.com/us/en/home/careers-areas/corporate',
  companyDomain: 'careers.walmart.com',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'publisher-declared-india-board-access-check',
  extractionStrategy: 'official-india-market-to-exact-workday-country-board',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  exactCompanyMatchOnly: true,
  sourceAuthority: 'verified-first-party-india-careers+declared-workday-access-hold',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedIndiaJobCount: null,
  verifiedPublicJobCount: null,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'walmart/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default WALMART_CATALOG
