import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const FACTSPAN_CATALOG = {
  source: 'factspan',
  companyName: 'Factspan',
  officialBrandName: 'Factspan',
  adapter: 'script',
  homepageUrl: 'https://www.factspan.com/',
  companyCareerPage: 'https://www.factspan.com/current-opening-jobs/',
  parentCareersPageUrl: 'https://www.factspan.com/careers/',
  companyDomain: 'factspan.com',
  atsPlatform: 'first-party-declared-oorwin-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'declared-unfiltered-15-row-public-pages+closing-census',
  extractionStrategy: 'active-corporate-frame+pinned-public-client-contract+native-employer-country-and-full-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedPublicJobCount: 8,
  verifiedIndiaJobCount: 8,
  verifiedSurfaceSummary:
    'Current corporate careers pages declare the Factspan Oorwin frame. Its reviewed public controller exposes an unfiltered, paginated inventory for FACTSPAN ANALYTICS PRIVATE LIMITED. The captured inventory contains eight explicit India roles, each with full native description and matching posting date; the closing census matches. Missing expiry is left unknown. Changed scope, employer, country, criteria, controller, or pagination evidence remains a hold.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default FACTSPAN_CATALOG
