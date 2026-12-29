import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026 the exact homepage https://fivestargroup.in/ linked to https://fivestargroup.in/careers/ for Five-Star Business Finance Limited. Two matching public reads confirmed Company Culture and Contact us messaging with no trustworthy public jobs surface. Company-wide vacancy totals remain unknown and lifecycle cleanup is disabled.'

export const FIVE_STAR_BUSINESS_FINANCE_CATALOG = {
  source: 'fivestarbusinessfinance',
  companyName: 'Five Star Business Finance',
  officialBrandName: 'Five-Star Business Finance Limited',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  homepageUrl: 'https://fivestargroup.in/',
  companyCareerPage: 'https://fivestargroup.in/careers/',
  careerPageUrl: 'https://fivestargroup.in/careers/',
  companyDomain: 'fivestargroup.in',
  atsPlatform: 'official-company-careers-empty-shell',
  countryFilter: 'India',
  paginationStrategy: 'homepage-plus-reconciled-contact-careers-shell',
  extractionStrategy: 'exact-first-party-contact-careers-shell-with-inventory-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'fivestarbusinessfinance/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default FIVE_STAR_BUSINESS_FINANCE_CATALOG
