import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const APTECH_CATALOG = {
  source: 'aptech',
  companyName: 'Aptech',
  officialBrandName: 'Aptech Limited',
  adapter: 'script',
  homepageUrl: 'https://www.aptech-worldwide.com/',
  companyCareerPage: 'https://www.aptech-worldwide.com/careers-with-aptech',
  careersApiUrl: 'https://api.aptech-worldwide.com/careers/getlist',
  sitemapUrl: 'https://www.aptech-worldwide.com/sitemap.xml',
  companyDomain: 'aptech-worldwide.com',
  atsPlatform: 'first-party-careers-api',
  countryFilter: 'India',
  authoritativeCurrentPublication: true,
  currentCareerPageUrl: 'https://www.aptech-worldwide.com/careers-with-aptech/',
  paginationStrategy: 'complete-declared-Careers-array+closing-full-criteria+final-inventory',
  extractionStrategy:
    'current-rendered-careers-route+reviewed-client-and-styles+full-native-api-criteria+exact-city-or-country-scope',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: null,
  verifiedSurfaceSummary:
    'Verify https://www.aptech-worldwide.com/ and its current https://www.aptech-worldwide.com/careers-with-aptech/ publisher on every run, including the declared client and stylesheet bodies. The reviewed client requests the complete https://api.aptech-worldwide.com/careers/getlist Careers array and renders all four native criteria fields with role-specific email applications. Compare opening, closing and final full API records; retain native dates and location text. Exact project-supported city names or explicit native countries determine India scope; unknown or contradictory records retain a coverage hold. Completeness covers the declared public board, not all company hiring.',
  dryRunFile: 'aptech/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default APTECH_CATALOG
