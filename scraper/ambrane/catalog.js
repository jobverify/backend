import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const HISTORICAL_VERIFIED_SURFACE_SUMMARY =
  'Verified on July 15, 2026 that https://ambraneindia.com/ is the live first-party Ambrane homepage, that https://ambraneindia.com/pages/career is a live first-party empty career shell titled "Career" with no public job listings or ATS handoff, that https://ambraneindia.com/careers, https://ambraneindia.com/career, https://ambraneindia.com/jobs, https://ambraneindia.com/join-us, https://ambraneindia.com/openings, https://ambraneindia.com/pages/careers, https://ambraneindia.com/pages/jobs, and https://ambraneindia.com/pages/join-us returned 404 during live checks, and that https://ambraneindia.com/sitemap.xml did not publish a trustworthy public jobs surface. There is no trustworthy public jobs surface on the first-party Ambrane domain.'

export const VERIFIED_SURFACE_SUMMARY =
  'The current official Ambrane homepage has no Careers handoff. The exact configured Shopify Career page returns HTTP 200 with its own canonical, noindex and nofollow declarations, and an empty active main section. India and company vacancy totals remain unknown and lifecycle cleanup is disabled.'

export const AMBRANE_CATALOG = {
  source: 'ambrane',
  companyName: 'Ambrane',
  officialBrandName: 'Ambrane',
  adapter: 'script',
  homepageUrl: 'https://ambraneindia.com/',
  companyCareerPage: 'https://ambraneindia.com/pages/career',
  careerPageUrl: 'https://ambraneindia.com/pages/career',
  sitemapUrl: 'https://ambraneindia.com/sitemap.xml',
  checkedMissingRouteUrls: [
    'https://ambraneindia.com/careers',
    'https://ambraneindia.com/career',
    'https://ambraneindia.com/jobs',
    'https://ambraneindia.com/join-us',
    'https://ambraneindia.com/openings',
    'https://ambraneindia.com/pages/careers',
    'https://ambraneindia.com/pages/jobs',
    'https://ambraneindia.com/pages/join-us',
  ],
  companyDomain: 'ambraneindia.com',
  atsPlatform: 'official-company-careers-empty-shell',
  countryFilter: 'India',
  paginationStrategy: 'matched-official-homepage-and-registered-career-shell',
  extractionStrategy: 'bounded-shopify-publisher-and-empty-career-main',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-07-15',
  authoritativeCurrentPublication: true,
  lastPublisherReviewOn: '2026-12-29',
  observedCareerMainEmpty: true,
  observedCareerRobots: 'noindex, nofollow',
  verifiedInventoryStatus: 'coverage-gap',
  verifiedIndiaJobCount: null,
  verifiedPublicJobCount: null,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  historicalVerifiedSurfaceSummary: HISTORICAL_VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'ambrane/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default AMBRANE_CATALOG
