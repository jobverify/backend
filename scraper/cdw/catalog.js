import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const CDW_CATALOG = {
  source: 'cdw',
  companyName: 'CDW',
  officialBrandName: 'CDW',
  adapter: 'script',
  homepageUrl: 'https://www.cdwjobs.com/',
  companyCareerPage: 'https://www.cdwjobs.com/search/jobs',
  companyDomain: 'cdwjobs.com',
  atsPlatform: 'first-party-careers-site',
  countryFilter: 'India',
  paginationStrategy: 'server-rendered-india-results-and-detail-pages',
  extractionStrategy: 'verified-search-handoff-and-public-india-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  zeroResultPolicy: 'coverage-gap',
  verifiedInventoryStatus: 'coverage-gap',
  verifiedOn: null,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'Public search access remains unverified. The registered scraper records an access denial on the search, India results or detail page as a coverage gap.',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'cdw/jobs.json',
}

export default CDW_CATALOG
