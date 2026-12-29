import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const INNOVACCER_CATALOG = {
  source: 'innovaccer',
  companyName: 'Innovaccer',
  officialBrandName: 'Innovaccer',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  companyCareerPage: 'https://innovaccer.com/careers',
  companyDomain: 'innovaccer.com',
  atsPlatform: 'workable',
  countryFilter: 'India',
  paginationStrategy: 'declared-first-party-jobs-page-with-unverified-company-scope',
  extractionStrategy: 'exact-current-careers-redirect+publisher-job-card-observations+legacy-workable-widget',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  officialCareersPageUrl: 'https://innovaccer.com/careers',
  officialJobsPageUrl: 'https://innovaccer.com/careers/jobs',
  currentCareersPageUrl: 'https://innovaccer.ai/careers',
  currentJobsPageUrl: 'https://innovaccer.ai/careers/jobs',
  workableAccountName: 'innovaccer-analytics',
  workableBoardUrl: 'https://apply.workable.com/innovaccer-analytics/',
  jobsFeedUrl: 'https://apply.workable.com/innovaccer-analytics/jobs.md',
  widgetApiUrl: 'https://apply.workable.com/api/v1/widget/accounts/innovaccer-analytics',
  dryRunFile: 'innovaccer/jobs.json',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'The registered Careers URL returned HTTP 301 to https://innovaccer.ai/careers. Its active Jobs page at https://innovaccer.ai/careers/jobs showed 85 Workable role cards, including 60 with explicit India locations. One published role confirmed the existing innovaccer-analytics account by redirect and encountered an access challenge at the native detail. Complete criteria, application evidence and India/company totals remain unverified. Current role observations carry a publication and cleanup hold.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default INNOVACCER_CATALOG
