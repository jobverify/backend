import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'The employer handoff https://www.boeing.com/careers/ redirects to https://jobs.boeing.com/. The current collector reconciles every card on https://jobs.boeing.com/search-jobs/India/185/2/1269750/22/79/50/2, including cards whose first location is outside India, against paired full native role details and final membership. It preserves all native workplaces and eligibility text. Workday application and rendered-page qualification remain held, and contradictory native locations are retained as unresolved evidence; no complete source or zero-inventory claim is made.'

export const BOEING_INDIA_CATALOG = {
  source: 'boeingindia',
  companyName: 'Boeing India',
  officialBrandName: 'Boeing',
  adapter: 'script',
  homepageUrl: 'https://www.boeing.com/careers/',
  careersLandingUrl: 'https://jobs.boeing.com/',
  companyCareerPage: 'https://jobs.boeing.com/search-jobs/India/185/2/1269750/22/79/50/2',
  searchResultsUrl: 'https://jobs.boeing.com/search-jobs/India/185/2/1269750/22/79/50/2',
  sampleJobUrl: 'https://jobs.boeing.com/job/bengaluru/experienced-software-engineer-ui-ux-designer/185/97595724928',
  companyDomain: 'jobs.boeing.com',
  atsPlatform: 'talentbrew-radancy',
  countryFilter: 'India',
  paginationStrategy: 'page-query',
  extractionStrategy: 'verified-careers-redirect+india-search-results+detail-pages+workday-apply-handoff',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: null,
  verifiedPublicJobCount: null,
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'boeingindia/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default BOEING_INDIA_CATALOG
