import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026, the official https://www.rbl.bank.in/careers page declared https://rblcareers.peoplestrong.com/. Matched responses at https://rblcareers.peoplestrong.com/api/cp/rest/altone/cp/jobs/v1?offset=0&limit=45 verified one public role. Its own current detail supplies a Mumbai, India worksite and full criteria. Application and company inventory scope remain unverified, and lifecycle cleanup is disabled.'

export const RBLBANK_CATALOG = {
  source: 'rblbank',
  companyName: 'RBL Bank',
  officialBrandName: 'RBL Bank Limited',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'rblbank/jobs.json',
  officialBrandSiteUrl: 'https://www.rbl.bank.in/',
  companyCareerPage: 'https://www.rbl.bank.in/careers',
  portalOrigin: 'https://rblcareers.peoplestrong.com',
  jobListingsUrl: 'https://rblcareers.peoplestrong.com/',
  jobsApiUrl:
    'https://rblcareers.peoplestrong.com/api/cp/rest/altone/cp/jobs/v1?offset=0&limit=45',
  companyDomain: 'rblcareers.peoplestrong.com',
  atsPlatform: 'peoplestrong',
  countryFilter: 'India',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedPublicJobCount: 1,
  verifiedIndiaJobCount: null,
  paginationStrategy: 'official-careers-page-plus-peoplestrong-offset-limit-api',
  extractionStrategy: 'official-careers-page+direct-peoplestrong-handoff+peoplestrong-jobs-api',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default RBLBANK_CATALOG
