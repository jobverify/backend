import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const HAPPAY_CATALOG = {
  source: 'happay',
  companyName: 'Happay',
  officialBrandName: 'Happay',
  adapter: 'script',
  homepageUrl: 'https://happay.com/',
  companyCareerPage: 'https://happay.com/careers/',
  jobsPageUrl: 'https://happay.com/jobs/',
  contactPageUrl: 'https://happay.com/contact-us/',
  atsPlatform: 'official-company-site-unresolved-listing-contract',
  countryFilter: 'India',
  paginationStrategy: 'current-careers-and-declared-hiring-contact',
  extractionStrategy:
    'current-happay-careers+first-party-general-hiring-contact',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'happay.com',
  verifiedOn: '2026-12-29',
  verifiedInventoryStatus: 'coverage-gap',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'evidence-required',
  verifiedSurfaceSummary:
    'The current Happay Careers page shows a Current Openings heading and links to an official contact page. The contact page publishes a general Happay hiring contact and names MakeMyTrip (India) Limited. The two pages leave the current vacancy inventory unknown.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'happay/jobs.json',
}

export default HAPPAY_CATALOG
