import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VSERVE_EBUSINESS_SOLUTIONS_CATALOG = {
  source: 'vserveebusinesssolutions',
  companyName: 'Vserve Ebusiness Solutions',
  officialBrandName: 'Vserve eBusiness Solutions',
  adapter: 'script',
  homepageUrl: 'https://vservesolution.com/',
  companyCareerPage: 'https://vservesolution.com/careers/',
  companyDomain: 'vservesolution.com',
  atsPlatform: 'first-party-careers-page-plus-embedded-zoho-recruit-portal',
  countryFilter: 'India',
  paginationStrategy: 'single-embedded-zoho-roster-reconciled-after-role-reads',
  extractionStrategy:
    'first-party-zoho-handoff+native-role-and-employer-identity+native-country-filter',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-30',
  verifiedPublicJobCount: 43,
  verifiedIndiaJobCount: 42,
  verifiedSurfaceSummary:
    'On December 30, 2026, the Zoho Recruit board embedded at https://vservesolution.com/careers/ listed 43 roles. Native employer and country data verified 42 India roles and one role in Pasig, Philippines. The public roster matched before and after the detail reads.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'vserveebusinesssolutions/jobs.json',
}

export default VSERVE_EBUSINESS_SOLUTIONS_CATALOG
