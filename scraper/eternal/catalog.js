import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'The official Eternal Careers page and its current first-party Careers module publish an employee-referral hiring policy. The public policy leaves current India and company vacancy totals unknown. Cleanup is disabled.'

export const ETERNAL_CATALOG = {
  source: 'eternal',
  companyName: 'Eternal',
  officialBrandName: 'Eternal',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'eternal/jobs.json',
  homepageUrl: 'https://www.eternal.com/',
  companyCareerPage: 'https://www.eternal.com/careers/',
  canonicalCareerUrl: 'https://eternal.com/careers',
  companyDomain: 'eternal.com',
  checkedNoJobsRouteUrls: [
    'https://www.eternal.com/jobs/',
    'https://www.eternal.com/join-us/',
    'https://www.eternal.com/work-with-us/',
  ],
  robotsTxtUrl: 'https://www.eternal.com/robots.txt',
  sitemapUrl: 'https://www.eternal.com/sitemap.xml',
  notFoundPageTitle: 'Page Not Found | Eternal',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'declared-careers-module',
  extractionStrategy: 'official-eternal-careers+declared-public-referral-policy',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedInventoryStatus: 'coverage-gap',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  zeroResultPolicy: 'coverage-gap',
  backfillMode: 'discovery-only',
  authoritativeCurrentPublication: true,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default ETERNAL_CATALOG
