import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SREI_CATALOG = {
  source: 'srei',
  companyName: 'SREI',
  officialBrandName: 'SREI',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  companyCareerPage: 'https://www.srei.com/careers',
  companyDomain: 'srei.com',
  jobListingsUrl: 'https://www.myemploywise.com/asperm/servlet/website?customer_code=srei',
  portalOrigin: 'https://www.myemploywise.com',
  atsPlatform: 'official-employwise-public-positions',
  countryFilter: 'India',
  paginationStrategy: 'reconciled-first-page-with-remaining-pages-unverified',
  extractionStrategy: 'verified-employwise-first-page-native-position-observations',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026 the exact SREI careers page https://www.srei.com/careers declared the EmployWise Open Positions portal https://www.myemploywise.com/asperm/servlet/website?customer_code=srei. The reviewed public listing reconciled five first-page positions and reported 35 across seven pages. The anonymously requested next page returned an XML error. Role-specific application URLs and company-wide vacancy totals remain unverified, and lifecycle cleanup is disabled.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default SREI_CATALOG
