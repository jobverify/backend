import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'The current registered Careers URL returns HTTP 307 to the same page with an unqualified opaque reference. Current India and company vacancy totals remain unknown.'

export const GIVA_CATALOG = {
  source: 'giva',
  companyName: 'GIVA',
  officialBrandName: 'GIVA Jewellery',
  adapter: 'script',
  homepageUrl: 'https://www.giva.co/',
  companyCareerPage: 'https://www.giva.co/pages/careers',
  companyDomain: 'giva.co',
  atsPlatform: 'official-company-site-unresolved-listing-contract',
  countryFilter: 'India',
  paginationStrategy: 'current-careers-first-with-exact-publisher-validation',
  extractionStrategy:
    'exact-current-careers-response-and-verified-giva-publisher',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedInventoryStatus: 'coverage-gap',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  zeroResultPolicy: 'evidence-required',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'giva/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default GIVA_CATALOG
