import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const REPLICON_CATALOG = {
  source: 'replicon',
  companyName: 'Replicon',
  officialBrandName: 'Replicon',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'replicon/jobs.json',
  companyCareerPage: 'https://www.replicon.com/company/careers/',
  redirectCareersUrl: 'https://www.deltek.com/company/careers/',
  genericSearchJobsUrl: 'https://careers.deltek.com/',
  searchApiUrl: 'https://jobsapi-google.m-cloud.io/api/job/search',
  searchApiCompanyName: 'companies/d78c5717-c840-461e-8f42-7e005f1a8068',
  upstreamCompanyName: 'Deltek',
  companyDomain: 'replicon.com',
  atsPlatform: 'deltek-careers-google-jobs-api',
  countryFilter: 'India',
  paginationStrategy: 'deltek-india-country-facet-offset-pagination-with-closing-reconciliation',
  extractionStrategy: 'replicon-to-deltek-careers-handoff-and-role-detail-confirmed-replicon-duties',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'coverage-gap',
  verifiedOn: '2026-12-30',
  verifiedSurfaceSummary: 'Replicon careers redirects to Deltek. The declared public board listed 32 India roles, of which two had Replicon duties confirmed on their public detail pages. The board has no Replicon filter, so the full Replicon inventory remains unverified.',
}

export default REPLICON_CATALOG
