import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const DEAL_SHARE_CATALOG = {
  source: 'dealshare',
  companyName: 'DealShare',
  adapter: 'script',
  companyCareerPage: 'https://about.dealshare.in/careers',
  homepageUrl: 'https://www.dealshare.in/',
  aboutHubUrl: 'https://about.dealshare.in/',
  directCareersRouteUrl: 'https://about.dealshare.in/careers',
  companyDomain: 'dealshare.in',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'paired-homepage-and-public-about-hub',
  extractionStrategy: 'verified-homepage-handoff+exact-public-about-client-navigation+unknown-vacancy-inventory',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-28',
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: 'The current DealShare homepage sends both About Us and Careers navigation to its public About hub. The reviewed public client declares the Careers route. Earlier direct access was denied. Current vacancy inventory, work countries, and employer-wide totals remain unverified.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default DEAL_SHARE_CATALOG
