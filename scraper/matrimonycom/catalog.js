import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'The official https://www.matrimony.com/careers page links to https://matrimonycareers.peoplestrong.com/portal/job/joblist, which returned the ordinary Candidate Portal shell with HTTP 404. The linked public client and matching tenant configuration establish https://matrimonycareers.peoplestrong.com/api/cp/rest/altone/cp/jobs/v1?offset=0&limit=45. Two matching reads returned zero postings on December 29, 2026. This count covers the configured tenant board. Wider Matrimony.com vacancy totals are unknown.'

export const MATRIMONYCOM_CATALOG = {
  source: 'matrimonycom',
  companyName: 'Matrimony.com',
  officialBrandName: 'Matrimony.com Limited',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'matrimonycom/jobs.json',
  officialBrandSiteUrl: 'https://www.matrimony.com/',
  companyCareerPage: 'https://www.matrimony.com/careers',
  portalOrigin: 'https://matrimonycareers.peoplestrong.com',
  jobListingsUrl: 'https://matrimonycareers.peoplestrong.com/portal/job/joblist',
  jobsApiUrl:
    'https://matrimonycareers.peoplestrong.com/api/cp/rest/altone/cp/jobs/v1?offset=0&limit=45',
  companyDomain: 'matrimonycareers.peoplestrong.com',
  atsPlatform: 'peoplestrong',
  countryFilter: 'India',
  verifiedPublicJobCount: 0,
  paginationStrategy: 'declared-peoplestrong-public-roster-stability',
  extractionStrategy: 'verified-matrimony-careers+exact-peoplestrong-listing+stable-native-roster',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default MATRIMONYCOM_CATALOG
