import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { DECLARED_LINKEDIN_JOBS, LINKEDIN_COMPANY, SNAPDEAL_HOMEPAGE } from './currentLinkedIn.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SNAPDEAL_CATALOG = {
  source: 'snapdeal',
  companyName: 'Snapdeal',
  officialBrandName: 'Snapdeal',
  adapter: 'script',
  companyCareerPage: SNAPDEAL_HOMEPAGE,
  officialCareersPageUrl: SNAPDEAL_HOMEPAGE,
  officialAboutPageUrl: 'https://www.snapdeal.com/page/about-us',
  officialCareersHandoffUrl: LINKEDIN_COMPANY,
  linkedinCompanyPageUrl: LINKEDIN_COMPANY,
  linkedinWorldwideJobsUrl: DECLARED_LINKEDIN_JOBS,
  companyDomain: 'snapdeal.com',
  atsPlatform: 'linkedin-guest-search',
  countryFilter: 'India',
  authoritativeCurrentPublication: true,
  paginationStrategy: 'employer-declared-linkedin-see-jobs',
  extractionStrategy: 'official-homepage-linkedin-company-handoff+declared-job-search-access-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-28',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedSurfaceSummary:
    "Snapdeal's current canonical homepage declares its LinkedIn company profile. The reciprocal profile confirms organization 2100709 and declares the exact public See jobs route, which returned HTTP 429. India and company-wide vacancy inventories are unknown.",
  dryRunFile: 'snapdeal/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default SNAPDEAL_CATALOG
