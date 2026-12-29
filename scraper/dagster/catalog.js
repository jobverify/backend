import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Dagster Careers redirects to the reviewed Prefect Careers publisher. The declared Prefect Ashby board verified three roles, two in the U.S. and one in the U.K., and zero India vacancies. The records keep their Prefect publisher identity. Wider Dagster and company-wide totals remain unknown and lifecycle cleanup is disabled.'

export const DAGSTER_CATALOG = {
  source: 'dagster',
  companyName: 'Dagster',
  officialBrandName: 'Dagster Labs',
  adapter: 'script',
  homepageUrl: 'https://dagster.io/',
  companyCareerPage: 'https://dagster.io/company/careers',
  greenhouseBoardUrl: 'https://job-boards.greenhouse.io/dagsterlabs',
  ashbyPublicBoardUrl: 'https://jobs.ashbyhq.com/prefect',
  companyDomain: 'dagster.io',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  atsPlatform: 'ashby',
  countryFilter: 'India',
  paginationStrategy: 'declared-prefect-redirect-with-opening-closing-and-final-roster',
  extractionStrategy:
    'verified-dagster-redirect+current-prefect-ashby-declaration+native-role-countries',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  dryRunFile: 'dagster/jobs.json',
  verifiedOn: '2026-12-29',
  verifiedInventoryStatus: 'complete-configured-board',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default DAGSTER_CATALOG
