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
  verifiedOn: '2026-12-30',
  verifiedPublicJobCount: 6,
  verifiedIndiaJobCount: 6,
  zeroResultPolicy: 'evidence-required',
  verifiedSurfaceSummary:
    'Factspan’s current Oorwin board lists six India roles. Both roster reads agreed on all six, and each public role detail verified the employer, worksite, original posting date and full criteria. Four roles satisfy the publication filters.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default FACTSPAN_CATALOG
