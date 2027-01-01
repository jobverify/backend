import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOARD } from './currentJobvite.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'TiVo’s careers link leads to Xperi’s shared Jobvite board. Three views agreed on eight postings, and the two India postings identify Xperi as the employer. The board leaves TiVo India’s vacancy count unresolved.'

export const TIVO_INDIA_CATALOG = {
  source: 'tivoindia',
  companyName: 'TiVo India',
  officialBrandName: 'TiVo',
  adapter: 'script',
  companyCareerPage: 'https://xperi.com/careers/',
  officialBrandHomepageUrl: 'https://www.tivo.com/',
  officialCareersPageUrl: 'https://xperi.com/careers/',
  officialLocationsPageUrl: 'https://xperi.com/company/locations/',
  jobsBoardUrl: BOARD,
  companyDomain: 'tivo.com',
  atsPlatform: 'first-party-delegated-jobvite',
  countryFilter: 'India',
  paginationStrategy: 'three-reconciled-shared-jobvite-views',
  extractionStrategy:
    'brand-publisher-handoff-and-owned-native-role-country-and-employer',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: null,
  zeroResultPolicy: 'coverage-gap',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'tivoindia/jobs.json',
  modulePath: path.join(currentDir, 'script.js'),
}

export default TIVO_INDIA_CATALOG
