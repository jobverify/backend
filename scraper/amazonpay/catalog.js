import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AMAZON_PAY_CATALOG = {
  source: 'amazonpay',
  companyName: 'Amazon Pay',
  officialBrandName: 'Amazon Pay',
  adapter: 'script',
  companyCareerPage: 'https://www.amazon.jobs/en/search?base_query=Amazon%20Pay&normalized_country_code%5B%5D=IND',
  searchApiUrl: 'https://www.amazon.jobs/en/search.json?offset=0&result_limit=10&sort=relevant&base_query=Amazon%20Pay&normalized_country_code%5B%5D=IND',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'verified-amazon-jobs-entry-and-legacy-json-offset',
  extractionStrategy: 'exact-amazon-pay-india-search-with-reviewed-atoz-coverage-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'amazon.jobs',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'Verified on December 29, 2026 that the exact Amazon Jobs Amazon Pay India search redirects to Amazon A to Z. The declared destination preserves the Amazon Pay query and carries the original India filter only inside the original-URL fragment. The published guest client uses that fragment for source attribution and exposes a separate Country facet. The reviewed handoff provides no verified active India filter or Amazon Pay India vacancy total.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default AMAZON_PAY_CATALOG
