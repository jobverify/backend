import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SPARX_IT_SOLUTIONS_CATALOG = {
  source: 'sparxitsolutions',
  companyName: 'SPARX IT Solutions',
  officialBrandName: 'SparxIT',
  adapter: 'script',
  homepageUrl: 'https://www.sparxitsolutions.com/',
  companyCareerPage: 'https://www.sparxitsolutions.com/career',
  historicalCareersUrl: 'https://www.sparxitsolutions.com/career.shtml',
  atsPlatform: 'first-party-careers-accordion',
  countryFilter: 'India',
  paginationStrategy: 'opening-and-closing-first-party-careers-accordion',
  extractionStrategy: 'verified-canonical-careers+reviewed-accordion-renderer+role-criteria-and-mail-application',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  normalizationProfile: 'engineering-default',
  companyDomain: 'sparxitsolutions.com',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026, the historical SPARX IT Solutions careers URL returned HTTP 301 to the current canonical /career page. The verified careers page displays twelve accordion role rows in Noida, and its reviewed renderer opens the associated criteria and first-party mail application controls. The observed role rows cover this public careers page. India and company-wide totals remain unknown, with lifecycle cleanup disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default SPARX_IT_SOLUTIONS_CATALOG
