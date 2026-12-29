import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { AERIES_NATIVE_EMPLOYER, AERIES_ZOHO_BOARD } from './currentZoho20261229.js'
import { BOARD as LEGACY_BOARD } from './nativeContract.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AERIES_TECHNOLOGY_CATALOG = {
  source: 'aeriestechnology',
  companyName: 'Aeries Technology',
  officialBrandName: 'Aeries Technology',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  homepageUrl: 'https://aeriestechnology.com/',
  companyCareerPage: 'https://aeriestechnology.com/careers/',
  jobsBoardUrl: AERIES_ZOHO_BOARD,
  legacyJobsBoardUrl: LEGACY_BOARD,
  nativeEmployerName: AERIES_NATIVE_EMPLOYER,
  atsPlatform: 'zohorecruit',
  countryFilter: 'India',
  paginationStrategy: 'native-public-portal-roster-and-closing-roster-reconciliation',
  extractionStrategy: 'official-careers-handoff+verified-zoho-client+public-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'aeriestechnology.com',
  verifiedOn: '2026-12-29',
  sourceScopeComplete: false,
  companyIndiaTotal: null,
  companyGlobalTotal: null,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The official Aeries Technology careers page declares the PeoplePlus Zoho portal. Its native employer is ATG Business Solutions Private Limited and its observed public roster held 25 published, unlocked India rows. The former TalentRecruit board returned HTTP 404. Company-wide totals remain unknown and cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default AERIES_TECHNOLOGY_CATALOG
