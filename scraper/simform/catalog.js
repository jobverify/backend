import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SIMFORM_CATALOG = {
  source: 'simform',
  companyName: 'Simform',
  officialBrandName: 'Simform',
  adapter: 'script',
  officialCareersPageUrl: 'https://www.simform.com/careers/',
  companyCareerPage: 'https://www.simform.com/current-openings/',
  atsPlatform: 'first-party-kula-wordpress-proxy',
  countryFilter: 'India',
  paginationStrategy: 'native-total-page-counts-and-closing-inventory-reconciliation',
  extractionStrategy:
    'declared-current-kula-client+read-only-native-proxy+full-details+explicit-country+coverage-holds',
  zeroResultPolicy: 'evidence-required',
  lifecycleCleanupAllowed: false,
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'simform.com',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'The current Simform Careers page declares a Kula board through its first-party WordPress read proxy. Opening and closing inventories reconciled 26 posted India roles. Every role matched a native detail with explicit India offices, the full description and a publication date. Lifecycle cleanup is disabled.',
  dryRunFile: 'simform/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default SIMFORM_CATALOG
