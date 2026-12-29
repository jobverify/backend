import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const TRUMINDS_SOFTWARE_SYSTEMS_CATALOG = {
  source: 'trumindssoftwaresystems',
  companyName: 'Truminds Software Systems',
  officialBrandName: 'Truminds Software Systems Private Limited',
  adapter: 'script',
  homepageUrl: 'https://www.truminds.com/',
  companyCareerPage: 'https://www.truminds.com/en/careers',
  handoffBoardUrl: 'https://truminds.turbohire.co/careerpage/2b7541be-4b35-4cd3-8ba3-09173acb3de9',
  orgId: '2b7541be-4b35-4cd3-8ba3-09173acb3de9',
  atsPlatform: 'turbohire',
  countryFilter: 'India',
  paginationStrategy: 'verified-streamed-careers-handoff-plus-paired-native-inventory',
  extractionStrategy: 'verified-current-employer-handoff+turbohire-board+full-native-role-details',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  normalizationProfile: 'engineering-default',
  companyDomain: 'truminds.com',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026, the completed Truminds careers page declared the same verified TurboHire tenant from both its United States and India controls. Four India role records were observed on that public board with corresponding native detail responses. The observation is scoped to the declared board. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'trumindssoftwaresystems/jobs.json',
}

export default TRUMINDS_SOFTWARE_SYSTEMS_CATALOG
