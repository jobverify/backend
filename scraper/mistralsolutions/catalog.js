import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const MISTRAL_SOLUTIONS_CATALOG = {
  source: 'mistralsolutions',
  companyName: 'Mistral Solutions',
  officialBrandName: 'Mistral Solutions',
  adapter: 'script',
  companyCareerPage: 'https://mistralsolutions.com/career/careers-job-listings/',
  atsPlatform: 'official-company-careers-table',
  countryFilter: 'India',
  paginationStrategy: 'single-careers-table-page',
  extractionStrategy:
    'verified-first-party-careers-page+html-job-table+docx-detail-links+google-forms-apply-links',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'mistralsolutions.com',
  verifiedOn: '2026-12-27',
  verifiedInventoryStatus: 'coverage-gap',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The December 27 run observed HTTP 403 at the exact registered Mistral Solutions Careers page. Earlier careers table and role document observations remain historical. Current India and company vacancy totals remain unknown and cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'mistralsolutions/jobs.json',
}

export default MISTRAL_SOLUTIONS_CATALOG
