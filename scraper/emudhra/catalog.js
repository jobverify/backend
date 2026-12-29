import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026, the registered India careers URL returned HTTP 301 to https://emudhra.com/en-in/employee-engagement. The branded destination and India homepage returned HTTP 200 and link to each other. The current surfaces expose employee engagement content with no declared vacancy inventory or role locations. India and company-wide vacancy totals remain unknown.'

export const EMUDHRA_CATALOG = {
  source: 'emudhra',
  companyName: 'eMudhra',
  officialBrandName: 'eMudhra',
  adapter: 'script',
  homepageUrl: 'https://emudhra.com/en-in/',
  companyCareerPage: 'https://emudhra.com/en-in/careers',
  careerPageUrl: 'https://emudhra.com/en-in/careers',
  employeeEngagementUrl: 'https://emudhra.com/en-in/employee-engagement',
  globalCareerPageUrl: 'https://emudhra.com/en/careers',
  publishedOpeningsUrl: 'https://emudhra.com/en/careers-open-positions',
  checkedBrokenOpeningsUrls: [
    'https://emudhra.com/en/careers-open-positions',
    'https://emudhra.com/en-in/careers-open-positions',
  ],
  sitemapUrl: 'https://emudhra.com/sitemap.xml',
  companyDomain: 'emudhra.com',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'verified-current-careers-redirect-and-employee-engagement',
  extractionStrategy: 'exact-careers-redirect+reciprocal-current-corporate-publisher+inventory-hold',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'emudhra/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default EMUDHRA_CATALOG
