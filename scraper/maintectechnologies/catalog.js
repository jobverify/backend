import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026, the Maintec WordPress collection returned three published role IDs: 28803, 28800, and 28778. Those IDs match the active public archive rows and role details. The verified archive page also lists seven explicitly expired rows. The three published roles were originally dated July 2025 and have no verified worksite. Two specify US Eastern work hours. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.'

export const MAINTEC_TECHNOLOGIES_CATALOG = {
  source: 'maintectechnologies',
  companyName: 'Maintec Technologies',
  officialBrandName: 'Maintec',
  adapter: 'script',
  homepageUrl: 'https://maintec.com/',
  companyCareerPage: 'https://maintec.com/jobs/',
  jobsApiUrl: 'https://maintec.com/wp-json/wp/v2/awsm_job_openings',
  companyDomain: 'maintec.com',
  atsPlatform: 'first-party-jobs-archive-ambiguous-india-location',
  countryFilter: 'India',
  paginationStrategy: 'reconciled-current-archive-plus-public-wordpress-collection',
  extractionStrategy: 'verified-archive+bound-wordpress-role-details+scoped-worksite-holds',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'maintectechnologies/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default MAINTEC_TECHNOLOGIES_CATALOG
