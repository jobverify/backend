import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AGILOFT_INDIA_CATALOG = {
  source: 'agiloftindia',
  companyName: 'Agiloft India',
  officialBrandName: 'Agiloft',
  adapter: 'script',
  companyCareerPage: 'https://www.agiloft.com/careers',
  historicalCareerPage: 'https://www.agiloft.com/careers/',
  germanCareersUrl: 'https://www.agiloft.com/de/careers',
  companyDomain: 'agiloft.com',
  officialCareersAliasUrl: 'https://www.agiloft.com/about-us/careers/',
  officialLeverBoardUrl: 'https://jobs.lever.co/agiloft',
  leverApiUrl: 'https://api.lever.co/v0/postings/agiloft?mode=json',
  atsPlatform: 'lever',
  countryFilter: 'India',
  paginationStrategy: 'paired-official-locales-and-single-lever-board-inventory',
  extractionStrategy:
    'agiloft-english-and-german-careers+same-declared-lever-inventory+native-worksites',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedInventoryStatus: 'complete-inventory',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  zeroResultPolicy: 'evidence-required',
  verifiedSurfaceSummary:
    'The canonical English and German Agiloft Careers pages declare the same current public Lever account. The configured board reconciles 18 U.S. and Canada roles and verifies zero India roles. Wider India and company totals remain unknown.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default AGILOFT_INDIA_CATALOG
