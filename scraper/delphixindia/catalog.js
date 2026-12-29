import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Perforce Careers declares the current Perforce Delphix product page and the Perforce Lever board. The visible board and native feed agree on 12 roles, including five India postings explicitly assigned to QAC, ALM, Puppet or Akana. The configured board has zero Delphix India roles. Company-wide totals remain unknown and cleanup is disabled.'

export const DELPHIX_INDIA_CATALOG = {
  source: 'delphixindia',
  companyName: 'Delphix India',
  officialBrandName: 'Delphix',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'delphixindia/jobs.json',
  officialHomepageUrl: 'https://www.delphix.com/',
  resolvedHomepageUrl: 'https://www.perforce.com/products/delphix',
  companyCareerPage: 'https://www.perforce.com/careers',
  companyDomain: 'delphix.com',
  officialLeverBoardUrl: 'https://jobs.lever.co/perforce',
  leverApiUrl: 'https://api.lever.co/v0/postings/perforce?mode=json',
  brandKeyword: 'Delphix',
  verifiedIndiaLocationName: 'Pune, Maharashtra',
  atsPlatform: 'lever',
  countryFilter: 'India',
  paginationStrategy: 'matched-current-perforce-board-and-lever-feed-reads',
  extractionStrategy:
    'official-perforce-product-and-careers-declarations+lever-post-identity+worksite-and-product-filter',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedInventoryStatus: 'complete-configured-board',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default DELPHIX_INDIA_CATALOG
