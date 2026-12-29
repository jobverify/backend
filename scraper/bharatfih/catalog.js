import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const BHARAT_FIH_CATALOG = {
  source: 'bharatfih',
  companyName: 'Bharat FIH',
  adapter: 'script',
  companyCareerPage: 'https://bharatfih.com/',
  homepageUrl: 'https://bharatfih.com/',
  wwwHomepageUrl: 'https://www.bharatfih.com/',
  firstPartyCareerRouteUrls: [
    'https://bharatfih.com/careers',
    'https://www.bharatfih.com/careers',
  ],
  darwinboxJobsUrl: 'https://bharatfih.darwinbox.in/jobs',
  darwinboxShellRouteUrls: [
    'https://bharatfih.darwinbox.in/ms/candidatev2/main/careers/home',
    'https://bharatfih.darwinbox.in/ms/candidatev2/main/careers/allJobs',
    'https://bharatfih.darwinbox.in/ms/candidate/careers',
  ],
  darwinboxListingApiUrl: 'https://bharatfih.darwinbox.in/ms/candidateapi/job/alljobs?companyId=main',
  companyDomain: 'bharatfih.com',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy:
    'exact-official-coming-soon-homepage',
  extractionStrategy:
    'bounded-official-homepage-evidence',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-07-19',
  lastPublisherReviewOn: '2026-12-29',
  authoritativeCurrentPublication: true,
  observedPublisherHttpStatus: 200,
  verifiedInventoryStatus: 'coverage-gap',
  verifiedIndiaJobCount: null,
  verifiedPublicJobCount: null,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The exact official Bharat FIH homepage returned HTTP 200 under normal TLS validation and identifies a Bharat FIH coming-soon publisher. Its current body declares no recruiting surface. India and company vacancy totals remain unknown and lifecycle cleanup is disabled.',
  historicalVerifiedSurfaceSummary:
    'Verified on July 19, 2026 that https://bharatfih.com/ and https://www.bharatfih.com/ both failed public HTTPS hostname validation with a certificate mismatch, and https://bharatfih.com/careers plus https://www.bharatfih.com/careers failed the same way. On the likely ATS host, https://bharatfih.darwinbox.in/jobs redirected through /user/login to https://darwinbox.com/, https://bharatfih.darwinbox.in/ms/candidatev2/main/careers/home, https://bharatfih.darwinbox.in/ms/candidatev2/main/careers/allJobs, and https://bharatfih.darwinbox.in/ms/candidate/careers returned non-public candidate app shells with no job links, and the candidate jobs API at https://bharatfih.darwinbox.in/ms/candidateapi/job/alljobs?companyId=main returned "Invalid subdomain: bharatfih". There is no trustworthy public jobs surface for Bharat FIH on the verified date.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default BHARAT_FIH_CATALOG
