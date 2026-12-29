import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SAARTHI_CATALOG = {
  source: 'saarthi',
  companyName: 'Saarthi',
  officialBrandName: 'Saarthi',
  adapter: 'script',
  homepageUrl: 'https://joinsaarthi.com/',
  companyCareerPage: 'https://joinsaarthi.com/about',
  publicMarketplaceUrl: 'https://joinsaarthi.com/',
  companyDomain: 'joinsaarthi.com',
  atsPlatform: 'current-own-general-campus-programme-and-third-party-marketplace',
  countryFilter: 'India',
  paginationStrategy: 'paired-about-marketplace-and-campus-programme',
  extractionStrategy: 'reviewed-campus-programme-and-marketplace-employer-scope',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedInventoryStatus: 'discovery-only',
  lastPublisherReviewOn: '2026-12-29',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  authoritativeCurrentPublication: true,
  verifiedSurfaceSummary:
    'On December 29, 2026 the official About page, marketplace and Campus Ambassador page declared the same current Saarthi deployment. Saarthi advertises a campus programme with a general recruiting contact. Jobs from other employers appear in the marketplace. Current Saarthi India and wider vacancy totals remain unknown and lifecycle cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'saarthi/jobs.json',
}

export default SAARTHI_CATALOG
