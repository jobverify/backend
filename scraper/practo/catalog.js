import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PRACTO_CATALOG = {
  source: 'practo',
  companyName: 'Practo',
  officialBrandName: 'Practo',
  adapter: 'script',
  homepageUrl: 'https://www.practo.com/',
  companyCareerPage: 'https://careers.practo.com/practo/',
  companyDomain: 'practo.com',
  atsPlatform: 'zwayam-public-search',
  countryFilter: 'India',
  paginationStrategy: 'zwayam-native-page-totals-with-closing-roster-check',
  extractionStrategy: 'official-careers-client+native-active-roster+same-employer-role-and-worksite',
  zeroResultPolicy: 'evidence-required',
  lifecycleCleanupAllowed: false,
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  officialSearchApiUrl: 'https://public.zwayam.com/jobs/search',
  zwayamCompanyId: 'MTYzMDI=',
  zwayamDetailCompanyId: '16302',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'The current Practo careers client declares the public Zwayam search and role detail APIs. A live run reconciled 40 published roles and verified 39 India roles against matching employer-owned details. Public role admission requires the native active status, an exact role identity and a confirmed worksite. Lifecycle cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
}

export default PRACTO_CATALOG
