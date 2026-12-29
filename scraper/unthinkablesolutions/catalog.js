import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const UNTHINKABLE_SOLUTIONS_CATALOG = {
  source: 'unthinkablesolutions',
  companyName: 'Unthinkable Solutions',
  officialBrandName: 'Unthinkable Solutions',
  adapter: 'script',
  homepageUrl: 'https://www.unthinkable.co/',
  companyCareerPage: 'https://www.unthinkable.co/careers',
  companyDomain: 'unthinkable.co',
  atsPlatform: 'locomo',
  countryFilter: 'India',
  paginationStrategy: 'single-public-job-list',
  extractionStrategy: 'verified-first-party-locomo-list+native-role-details',
  authoritativeCurrentPublication: true,
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'Verified on December 28, 2026 UTC that the former careers URL redirects to the official Unthinkable Solutions careers page. Its current site program declares the same-origin Locomo vacancy list and individual native details. The feed publishes Gurgaon openings. Roles with missing native descriptions remain on hold, and company-wide inventory remains unverified.',
  dryRunFile: 'unthinkablesolutions/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default UNTHINKABLE_SOLUTIONS_CATALOG
