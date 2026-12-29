import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const MAHANAGAR_GAS_CATALOG = {
  source: 'mahanagargas',
  companyName: 'Mahanagar Gas',
  officialBrandName: 'Mahanagar Gas Limited',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'mahanagargas/jobs.json',
  homepageUrl: 'https://www.mahanagargas.com/',
  companyCareerPage: 'https://www.mahanagargas.com/',
  currentOpportunitiesUrl: 'https://www.mahanagargas.com/MGL-corporate/career/current-opp',
  companyDomain: 'mahanagargas.com',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'official-homepage-and-declared-current-opportunities-page',
  extractionStrategy: 'verified-first-party-angular-shell+declared-public-careers-page',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  sourceScopeComplete: false,
  companyIndiaTotal: null,
  companyGlobalTotal: null,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'The official Mahanagar Gas homepage and its declared Current Opportunities page both returned the branded Angular shell. The bounded public render displayed its initial zero label without a completed listing response. Vacancy totals remain unknown and cleanup is disabled.',
}

export default MAHANAGAR_GAS_CATALOG
