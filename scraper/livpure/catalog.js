import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'The official https://www.livpuresmart.com/ homepage links to https://livpurerecruit-careers.peoplestrong.com/home. That route returned the ordinary Candidate Portal shell with HTTP 404. The linked public client and matching tenant configuration establish https://livpurerecruit-careers.peoplestrong.com/api/cp/rest/altone/cp/jobs/v1?offset=0&limit=45. Two matching reads returned zero postings on December 29, 2026. This count covers the configured tenant board. Wider Livpure vacancy totals are unknown.'

export const LIVPURE_CATALOG = {
  source: 'livpure',
  companyName: 'Livpure',
  officialBrandName: 'Livpure Smart Homes Pvt Ltd',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'livpure/jobs.json',
  homepageUrl: 'https://www.livpuresmart.com/',
  companyCareerPage: 'https://www.livpuresmart.com/',
  portalOrigin: 'https://livpurerecruit-careers.peoplestrong.com',
  jobListingsUrl: 'https://livpurerecruit-careers.peoplestrong.com/home',
  jobsApiUrl:
    'https://livpurerecruit-careers.peoplestrong.com/api/cp/rest/altone/cp/jobs/v1?offset=0&limit=45',
  companyDomain: 'livpuresmart.com',
  atsPlatform: 'peoplestrong',
  countryFilter: 'India',
  verifiedPublicJobCount: 0,
  paginationStrategy: 'declared-peoplestrong-public-roster-stability',
  extractionStrategy: 'verified-livpure-homepage+exact-peoplestrong-tenant+stable-native-roster',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default LIVPURE_CATALOG
