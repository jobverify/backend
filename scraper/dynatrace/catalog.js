import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const DYNATRACE_CATALOG = {
  source: 'dynatrace',
  companyName: 'Dynatrace',
  officialBrandName: 'Dynatrace',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'dynatrace/jobs.json',
  officialCareersLandingUrl: 'https://www.dynatrace.com/careers/',
  companyCareerPage: 'https://www.dynatrace.com/careers/jobs/',
  locationsOverviewUrl: 'https://www.dynatrace.com/careers/locations/',
  bengaluruLocationUrl: 'https://www.dynatrace.com/careers/locations/bengaluru/',
  mumbaiLocationUrl: 'https://www.dynatrace.com/careers/locations/mumbai/',
  officialOfficeLocationsUrl: 'https://www.dynatrace.com/company/locations/',
  officialIndiaLegalEntity: 'Dynatrace India Software Operations Pvt. Ltd.',
  atsPlatform: 'first-party-coveo-careers-search',
  countryFilter: 'India',
  paginationStrategy:
    'declared-native-all-results-read+country-facet-counts+closing-inventory-reconciliation',
  extractionStrategy:
    'declared-current-astro-client+first-party-coveo-search+full-visible-role-criteria+explicit-country+coverage-holds',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'dynatrace.com',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'The December 6, 2026 All Dynatrace jobs publisher declares an unfiltered first-party Coveo search with 90 roles and a complete country census, including 10 explicit India roles. All 10 native detail pages establish employer, identity, country, dates, and full criteria; a closing read matches current membership. The server-rendered zero count is the client loading state. Complete public inventory and cleanup eligibility require all of these checks on each run.',
}

export default DYNATRACE_CATALOG
