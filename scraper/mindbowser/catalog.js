import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026, https://www.mindbowser.com/careers/ declared https://hr-1.in/829c17 as its active Current Openings link. The link returned HTTP 302 to the HROne career portal naming the Mindbowser tenant and carrying opaque routing fields. The public collector records this redirect metadata and holds current vacancy totals as unknown. The August 3, 2026 historical rendered capture observed six roles, including JO00115.'

export const MINDBOWSER_CATALOG = {
  source: 'mindbowser',
  companyName: 'Mindbowser',
  officialBrandName: 'Mindbowser',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'mindbowser/jobs.json',
  officialHomepageUrl: 'https://www.mindbowser.com/',
  companyCareerPage: 'https://www.mindbowser.com/careers/',
  companyDomain: 'mindbowser.com',
  hroneShortUrl: 'https://hr-1.in/829c17',
  atsPlatform: 'hrone',
  countryFilter: 'India',
  paginationStrategy: 'official-careers-page-plus-declared-public-handoff',
  extractionStrategy:
    'official-careers-identity+sanitized-hrone-redirect+coverage-gap',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  historicalRenderedJobCount: 6,
  historicalSampleJobId: 'JO00115',
  historicalRenderedOn: '2026-08-03',
  observedHROnePortalPath: 'https://career.hrone.cloud/career-portal',
  observedHROneRoutingStatus: 302,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  authoritativeCurrentPublication: true,
  verifiedInventoryStatus: 'coverage-gap',
  verifiedIndiaJobCount: null,
  verifiedPublicJobCount: null,
  lifecycleCleanupAllowed: false,
}

export default MINDBOWSER_CATALOG
