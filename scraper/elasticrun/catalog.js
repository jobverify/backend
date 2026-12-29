import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  "ElasticRun's official https://www.elastic.run/careers links directly to its exact PeopleStrong board at https://elasticruncareers.peoplestrong.com/job/joblist. The board serves a Candidate Portal shell and exposes an anonymous native roster at https://elasticruncareers.peoplestrong.com/api/cp/rest/altone/cp/jobs/v1?offset=0&limit=45. On December 29, 2026 it disclosed one open Mumbai, Maharashtra posting. Its attached description has different posting fields. Company-wide inventory is unknown."

export const ELASTIC_RUN_CATALOG = {
  source: 'elasticrun',
  companyName: 'ElasticRun',
  officialBrandName: 'ElasticRun',
  adapter: 'script',
  homepageUrl: 'https://www.elastic.run/',
  companyCareerPage: 'https://www.elastic.run/careers',
  careersPageUrl: 'https://www.elastic.run/careers',
  sitemapUrl: 'https://www.elastic.run/sitemap.xml',
  portalOrigin: 'https://elasticruncareers.peoplestrong.com',
  jobListingsUrl: 'https://elasticruncareers.peoplestrong.com/job/joblist',
  jobsApiUrl: 'https://elasticruncareers.peoplestrong.com/api/cp/rest/altone/cp/jobs/v1?offset=0&limit=45',
  companyDomain: 'elastic.run',
  atsPlatform: 'peoplestrong',
  countryFilter: 'India',
  paginationStrategy: 'peoplestrong-offset-limit-with-stable-roster',
  extractionStrategy: 'official-careers-delegation+peoplestrong-tenant-roster+role-and-worksite',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'elasticrun/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default ELASTIC_RUN_CATALOG
