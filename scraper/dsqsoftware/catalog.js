import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026, the exact configured https://dsqsoftware.com/ HTTPS request and separate A and AAAA lookups returned ENOTFOUND. The configured site provided no employer hiring declaration. India and company-wide vacancy totals are unknown.'

export const DSQ_SOFTWARE_CATALOG = {
  source: 'dsqsoftware',
  companyName: 'DSQ Software',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'dsqsoftware/jobs.json',
  companyCareerPage: 'https://dsqsoftware.com/',
  companyDomain: 'dsqsoftware.com',
  atsPlatform: 'official-company-site-unresolved',
  countryFilter: 'India',
  paginationStrategy: 'exact-configured-origin-check',
  extractionStrategy: 'configured-origin-availability-with-unverified-inventory',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default DSQ_SOFTWARE_CATALOG
