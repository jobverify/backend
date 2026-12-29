import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROPHECY_CATALOG = {
  source: 'prophecy',
  companyName: 'Prophecy',
  officialBrandName: 'Prophecy',
  adapter: 'script',
  homepageUrl: 'https://www.prophecy.ai/',
  companyCareerPage: 'https://www.prophecy.ai/careers',
  companyDomain: 'prophecy.ai',
  atsPlatform: 'greenhouse',
  countryFilter: 'India',
  paginationStrategy: 'official-careers-page-plus-greenhouse-departments-api',
  extractionStrategy:
    'verified-first-party-careers-page+embedded-greenhouse-departments-api+india-location-filter',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  greenhouseDepartmentsApiUrl:
    'https://boards-api.greenhouse.io/v1/boards/prophecysimpledatalabs/departments',
  greenhouseJobBoardPrefix: 'https://job-boards.greenhouse.io/prophecysimpledatalabs/jobs/',
  verifiedOn: '2026-12-29',
  verifiedInventoryStatus: 'complete-configured-board',
  authoritativeCurrentPublication: true,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'Prophecy Careers declares the Greenhouse departments feed. Both current snapshots list two U.S. vacancies. The native feed also publishes an India talent community for future positions. The configured roster has zero India vacancies, company-wide totals remain unknown, and lifecycle cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
}

export default PROPHECY_CATALOG
