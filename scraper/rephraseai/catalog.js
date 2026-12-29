import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026, the Rephrase AI homepage declared its first-party Careers page. Two matching public Careers responses displayed “No open roles right now.” The configured Careers count is zero. Wider company and India totals remain unknown, with cleanup disabled.'

export const REPHRASE_AI_CATALOG = {
  source: 'rephraseai',
  companyName: 'Rephrase.ai',
  officialBrandName: 'Rephrase AI',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'rephraseai/jobs.json',
  officialHomepageUrl: 'https://www.rephraseai.com/',
  aboutPageUrl: 'https://www.rephraseai.com/about',
  companyCareerPage: 'https://www.rephraseai.com/careers',
  jobsPageUrl: 'https://www.rephraseai.com/jobs',
  companyDomain: 'rephraseai.com',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  authoritativeCurrentPublication: true,
  paginationStrategy: 'matched-first-party-careers-reads',
  extractionStrategy: 'verified-current-employer-declaration+visible-publisher-vacancy-status',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedInventoryStatus: 'verified-empty',
  configuredCareersCount: 0,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default REPHRASE_AI_CATALOG
