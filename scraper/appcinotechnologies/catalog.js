import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const APPCINO_TECHNOLOGIES_CATALOG = {
  source: 'appcinotechnologies',
  companyName: 'Appcino Technologies',
  officialBrandName: 'Appcino Technologies | Part of Xebia',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  companyCareerPage: 'https://xebia.com/careers/',
  parentAcquisitionURL: 'https://xebia.com/news/global-it-consultancy-firm-xebia-group-acquires-appcino/',
  companyDomain: 'xebia.com',
  atsPlatform: 'parent-company-careers-hub',
  countryFilter: 'India',
  paginationStrategy: 'paired-parent-careers-and-acquisition',
  extractionStrategy: 'verified-xebia-publisher+appcino-acquisition+scoped-coverage-gap',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'coverage-gap',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'Xebia’s official announcement confirms the Appcino acquisition. Its current Careers page provides parent-company recruiting context. Current Appcino vacancy totals for India and globally remain unknown and cleanup is disabled.',
}

export default APPCINO_TECHNOLOGIES_CATALOG
