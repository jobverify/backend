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
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'simform.com',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'The December 6, 2026 current publisher declares a Kula client using a first-party WordPress read-only proxy. Its native inventory reports 42 roles; full details qualify 38 India roles, with two country conflicts and two recruitment-event lifecycle holds. The server-rendered no-jobs message is a loading-shell default. Complete company scope, browser execution, application routing, and lifecycle cleanup remain unverified.',
  dryRunFile: 'simform/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default SIMFORM_CATALOG
