import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'The canonical Tanla careers page declared the first-party Webflow listing. Its matching opening and closing responses showed 12 Hyderabad role links and a Load More control. All 12 role pages returned HTTP 200 and supplied authored criteria. They use an on-page form, with no independently verified application URL. Company-wide and India-wide vacancy totals are unknown.'

export const TANLA_PLATFORMS_CATALOG = {
  source: 'tanlaplatforms',
  companyName: 'Tanla Platforms',
  officialBrandName: 'Tanla Platforms Limited',
  adapter: 'script',
  homepageUrl: 'https://www.tanla.com/',
  companyCareerPage: 'https://www.tanla.com/careers',
  officialJobsHandoffUrl: 'https://www.tanla.com/careers/jobs-listing',
  verifiedSampleJobUrl: 'https://www.tanla.com/job-info/technical-project-manager',
  companyDomain: 'tanla.com',
  atsPlatform: 'first-party-job-board',
  countryFilter: 'India',
  authoritativeCurrentPublication: true,
  paginationStrategy: 'initial-webflow-listing-with-closing-roster-check',
  extractionStrategy: 'verified-first-party-webflow-listing+canonical-role-header-and-authored-criteria',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'tanlaplatforms/jobs.json',
  modulePath: path.join(currentDir, 'script.js'),
}

export default TANLA_PLATFORMS_CATALOG
