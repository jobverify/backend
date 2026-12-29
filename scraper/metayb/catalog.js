import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const METAYB_CATALOG = {
  source: 'metayb',
  companyName: 'Metayb',
  officialBrandName: 'Metayb',
  adapter: 'script',
  homepageUrl: 'https://metayb.ai/',
  companyCareerPage: 'https://metayb.ai/',
  companyDomain: 'metayb.ai',
  atsPlatform: 'keka-current-native',
  countryFilter: 'India',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  paginationStrategy: 'matched-native-array-and-bounded-four-role-detail-verification',
  extractionStrategy:
    'current-corporate-client+exact-keka-tenant+original-role-criteria+independent-closing-checks',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  nativeObservedRecordCount: 55,
  nativeIndiaCandidateCount: 50,
  verifiedPartialIndiaRoleCount: 4,
  observedEligibleCount: 3,
  verifiedInventoryStatus: 'coverage-gap',
  verifiedSurfaceSummary:
    'The current Metayb careers client declares its exact Keka tenant. Three matching native arrays contain 55 records, including 50 with explicit India country and five with unresolved geography. Four India roles have verified original public details and three meet existing publication rules. Wider totals remain unknown and cleanup is held.',
  dryRunFile: 'metayb/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default METAYB_CATALOG
