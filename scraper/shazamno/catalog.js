import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SHAZAM_NO_CATALOG = {
  source: 'shazamno',
  companyName: 'Shazam? no',
  officialBrandName: 'Shazam',
  adapter: 'script',
  homepageUrl: 'https://www.shazam.com/en-us',
  companyCareerPage: 'https://www.shazam.com/en-us',
  exactRowClassification: 'noisy-backlog-row',
  companyDomain: 'shazam.com',
  atsPlatform: 'current-configured-publisher-employer-identity-unverified',
  countryFilter: 'India',
  authoritativeCurrentPublication: true,
  paginationStrategy: 'exact-configured-publisher',
  extractionStrategy: 'configured-publisher-status-and-exact-employer-identity-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'The exact configured Shazam page returned HTTP 405 to an anonymous GET. The current publisher and recruiting employer identity for the source label Shazam? no are unverified. India and company-wide vacancy inventories are unknown.',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
}

export default SHAZAM_NO_CATALOG
