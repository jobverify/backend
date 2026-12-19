import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const QUADEYE_CATALOG = {
  source: 'quadeye',
  companyName: 'QuadEye',
  officialBrandName: 'Quadeye',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  homepageUrl: 'https://www.quadeye.com/',
  companyCareerPage: 'https://www.quadeye.com/jobs',
  careersPortalUrl: 'https://www.quadeye.com/jobs',
  careersApiUrl:
    'https://www.quadeye.com/api/zoho-recruit/job-openings',
  careersDetailHost: 'www.quadeye.com',
  companyDomain: 'quadeye.com',
  atsPlatform: 'first-party-public-api',
  countryFilter: 'India',
  paginationStrategy: 'all-public-api-rows+own-details+final-complete-inventory',
  extractionStrategy:
    'publisher-local-identity+full-own-criteria+native-workplaces-and-country-bound-offices',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  dryRunFile: 'quadeye/jobs.json',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'Verified 2026-12-06 with 80 retained public GET responses: all 20 current Quadeye jobs API rows were reconciled with their own full role pages/API criteria, current country-bound employer offices, and a final complete inventory after detail collection. 18 roles offer an India workplace and 2 have only foreign workplaces. Publisher-local IDs remain distinct from requisition IDs; absent native publication/expiry dates stay null. Generated schema dates and fallback country IN are not used as authority. Runtime access, identity, country conflict, criteria and closing-drift checks remain active; applications are not executed.',
}

export default QUADEYE_CATALOG
