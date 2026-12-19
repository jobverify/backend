import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Current official careers client declares list, detail and role-template APIs. Four API roles plus two client-switchable US roles are observed; Inside Sales Executive - SEA explicitly says Remote (India-based) and has full job/role criteria. Three API work countries remain unknown and the Tableau role-template response is empty. One India role is recoverable while source completion and cleanup remain held.'

export const SYSTECH_SOLUTIONS_CATALOG = {
  source: 'systechsolutions',
  companyName: 'Systech Solutions',
  officialBrandName: 'Systech Solutions',
  adapter: 'script',
  homepageUrl: 'https://systechusa.com/',
  companyCareerPage: 'https://systechusa.com/careers/',
  officialCareersPageUrl: 'https://systechusa.com/careers/',
  embeddedJobsListApiUrl:
    'https://prod-171.westus.logic.azure.com:443/workflows/67e48103c49d4bb78d575f18cebb36c1/triggers/manual/paths/invoke?api-version=2016-06-01&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=0AvRedg1d2FnScRDeHgN_FJM9mUgKuZaInXLg5Fy_Lc',
  embeddedJobsDetailApiUrl:
    'https://prod-125.westus.logic.azure.com:443/workflows/9c049c250c2b4aed831092094d3c61f0/triggers/manual/paths/invoke?api-version=2016-06-01&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=O_necFuH-pBhqeGk6KKpYwNEP1f0ax4lxGEPWbZ1kBA',
  usOpeningsPageUrl: 'https://systechusa.com/careers-us/',
  companyDomain: 'systechusa.com',
  atsPlatform: "first-party-careers-page-embedded-jobs-api",
  countryFilter: 'India',
  paginationStrategy: 'current-native-list-detail-role-apis-plus-declared-us-role-switch',
  extractionStrategy:
    'current-client-bound-read-only-apis+full-detail-hydration+explicit-work-country+coverage-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedPublicJobCount: 6,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'systechsolutions/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default SYSTECH_SOLUTIONS_CATALOG
