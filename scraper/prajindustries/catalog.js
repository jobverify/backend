import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PRAJ_INDUSTRIES_CATALOG = {
  source: 'prajindustries',
  companyName: 'Praj Industries',
  officialBrandName: 'Praj Industries',
  adapter: 'script',
  homepageUrl: 'https://www.praj.net/',
  companyCareerPage: 'https://www.praj.net/careers/',
  companyDomain: 'praj.net',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  authoritativeCurrentPublication: true,
  paginationStrategy: 'official-careers-page-and-declared-darwinbox-route',
  extractionStrategy: 'active-publisher-handoff+darwinbox-public-access-and-inventory-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  officialCareersHandoffUrl: 'https://praj.darwinbox.in/ms/candidate/careers',
  darwinboxOrigin: 'https://praj.darwinbox.in',
  darwinboxCompanyId: 'main',
  darwinboxJobsUrl: 'https://praj.darwinbox.in/jobs',
  darwinboxCandidateCareersUrl: 'https://praj.darwinbox.in/ms/candidate/careers',
  darwinboxPublicHomeUrl: 'https://praj.darwinbox.in/ms/candidatev2/main/careers/home',
  darwinboxPublicAllJobsUrl: 'https://praj.darwinbox.in/ms/candidatev2/main/careers/allJobs',
  darwinboxListingApiUrl: 'https://praj.darwinbox.in/ms/candidateapi/job/alljobs?companyId=main',
  darwinboxShellRouteUrls: [
    'https://praj.darwinbox.in/jobs',
    'https://praj.darwinbox.in/ms/candidate/careers',
    'https://praj.darwinbox.in/ms/candidatev2/main/careers/home',
    'https://praj.darwinbox.in/ms/candidatev2/main/careers/allJobs',
  ],
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'On December 28, 2026, the official Praj Industries careers page declared its SEARCH FOR JOB link to the Darwinbox candidate route. The declared route returned an HTTP 200 access challenge. The current reader records a coverage gap and leaves the company and India vacancy totals unknown. Historical fixtures retain the earlier blank shells and Cloudflare 403 response.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
}

export default PRAJ_INDUSTRIES_CATALOG
