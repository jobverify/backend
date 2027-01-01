import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'The registered scraper matched all 48 public postings across five opening and closing pages of the official Porsche Engineering Job Locator. Every published worksite was outside India.'

export const PORSCHE_ENGINEERING_INDIA_CATALOG = {
  source: 'porscheengineeringindia',
  companyName: 'Porsche Engineering India',
  officialBrandName: 'Porsche Engineering India',
  adapter: 'script',
  homepageUrl: 'https://www.porscheengineering.com/en/peg/',
  companyCareerPage: 'https://www.porscheengineering.com/en/peg/career/',
  officialCareersPageUrl: 'https://www.porscheengineering.com/en/peg/career/',
  companyDomain: 'porscheengineering.com',
  atsPlatform: 'porsche-job-locator-public',
  countryFilter: 'India',
  paginationStrategy: 'publisher-declared-engineering-search-with-paired-native-pages',
  extractionStrategy:
    'official-engineering-job-locator+exact-native-organization-criteria+typed-public-worksites',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T00:58:22.232Z',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: 0,
  verifiedInventoryStatus: 'verified-empty',
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  latestPublicInventoryCheck: {
    observedAt: '2026-12-30T00:58:22.232Z',
    scope: 'official public Porsche Engineering Job Locator',
    publishedPostings: 48,
    nativePages: 5,
    indiaJobs: 0,
  },
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'porscheengineeringindia/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default PORSCHE_ENGINEERING_INDIA_CATALOG
