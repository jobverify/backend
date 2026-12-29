import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const CI_INFOTECH_CATALOG = {
  source: 'ciinfotech',
  companyName: 'CI Infotech',
  officialBrandName: 'CI Infotech Pvt. Ltd.',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  companyCareerPage: 'https://ciinfotech.net/current-openings/',
  officialOpportunitiesURL: 'https://ciinfotech.net/apply-at-ci-infotech/',
  companyDomain: 'ciinfotech.net',
  atsPlatform: 'first-party-current-openings-page',
  countryFilter: 'India',
  paginationStrategy: 'single-first-party-openings-page',
  extractionStrategy: 'first-party-html-opening-cards+detail-link-extraction',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The original openings address returns HTTP 404. The corporate site declares the first-party Apply at CI Infotech listing. Its exact current JobWP program matches the previously reviewed bytes and the listing links one verified native role. Work country and legal hiring employer remain unresolved, and cleanup is disabled.',
}

export default CI_INFOTECH_CATALOG
