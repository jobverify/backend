import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const MAXGEN_TECHNOLOGIES_CATALOG = {
  source: 'maxgentechnologies',
  companyName: 'Maxgen Technologies',
  officialBrandName: 'Maxgen Technologies Pvt Ltd',
  adapter: 'script',
  homepageUrl: 'https://www.maxgentechnologies.com/',
  companyCareerPage: 'https://www.maxgentechnologies.com/career',
  jobsBoardUrl: 'https://maxgenapi.maxgentechnologies.com/jobs/',
  sampleDetailUrl:
    'https://www.maxgentechnologies.com/career/python-developer-with-0-1-year-of-experience',
  companyDomain: 'maxgentechnologies.com',
  atsPlatform: 'first-party-maxgen-public-jobs-api',
  countryFilter: 'India',
  paginationStrategy: 'paired-first-party-active-rosters',
  extractionStrategy: 'declared-careers-client-and-public-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-29',
  verifiedAt: '2026-12-29T23:05:47.429Z',
  verifiedInventoryStatus: 'complete-inventory',
  verifiedPublicJobCount: 5,
  verifiedIndiaJobCount: 5,
  verificationDisposition: 'verified-current-published-maxgen-board',
  verifiedSurfaceSummary:
    'The public careers client declares the active jobs feed. Both reads agreed on five Pune or Ahmedabad postings with matching public role descriptions. The feed supplies clock times without calendar dates.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'maxgentechnologies/jobs.json',
}

export default MAXGEN_TECHNOLOGIES_CATALOG
