import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SYMPHONY_CATALOG = {
  source: 'symphony',
  companyName: 'Symphony',
  officialBrandName: 'Symphony Limited',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'symphony/jobs.json',
  companyCareerPage: 'https://symphonylimited.com/careers/current-openings/',
  officialCareersPageUrl: 'https://symphonylimited.com/careers/current-openings/',
  officialCareersLandingUrl: 'https://symphonylimited.com/careers/',
  companyDomain: 'symphonylimited.com',
  atsPlatform: 'official-careers-page-no-current-openings',
  countryFilter: 'India',
  paginationStrategy: 'current-openings-page-and-declared-Hindi-alternate+closing-pages',
  extractionStrategy: 'active-complete-public-empty-content+reviewed-declared-controllers+matching-closing-pages',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-29T21:11:18.672Z',
  verifiedPublicJobCount: 0,
  verifiedIndiaJobCount: 0,
  verifiedInventoryStatus: 'verified-empty',
  zeroResultPolicy: 'evidence-required',
  backfillMode: 'live-parser',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The current English and Hindi openings pages both explicitly report zero vacancies. The scraper verified the declared site controllers and repeated both pages before qualifying the public roster.',
}

export default SYMPHONY_CATALOG
