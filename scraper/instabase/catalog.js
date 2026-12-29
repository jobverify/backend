import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const INSTABASE_CATALOG = {
  source: 'instabase',
  companyName: 'Instabase',
  officialBrandName: 'Instabase',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  modulePath: path.resolve(currentDir, 'script.js'),
  companyCareerPage: 'https://www.instabase.com/careers/jobs',
  officialCareersLandingUrl: 'https://www.instabase.com/careers',
  greenhouseJobsApiUrl: 'https://boards-api.greenhouse.io/v1/boards/instabase/jobs',
  greenhouseBoardUrl: 'https://job-boards.greenhouse.io/instabase',
  atsPlatform: 'greenhouse',
  countryFilter: 'India',
  paginationStrategy: 'single-greenhouse-jobs-api-content-page',
  extractionStrategy: 'verified-first-party-careers-pages+greenhouse-jobs-api+india-location-filter',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'instabase.com',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'The current Instabase Careers and Jobs pages remain available. The Jobs page still declares https://boards-api.greenhouse.io/v1/boards/instabase/jobs?content=true, which returns HTTP 404. The two role links redirect to the Greenhouse error page. India and company-wide vacancy totals remain unknown.',
  dryRunFile: 'instabase/jobs.json',
}

export default INSTABASE_CATALOG
