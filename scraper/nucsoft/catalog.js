import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const NUCSOFT_CATALOG = {
  source: 'nucsoft',
  companyName: 'Nucsoft',
  officialBrandName: 'NUCSOFT',
  adapter: 'script',
  homepageUrl: 'https://nucsoft.com/',
  companyCareerPage: 'https://nucsoft.com/career-base',
  openingsPageUrl: 'https://nucsoft.com/openings',
  applicationFormUrl: 'https://nucsoft.com/application-form',
  companyDomain: 'nucsoft.com',
  atsPlatform: 'first-party-careers-page-opening-links',
  countryFilter: 'India',
  paginationStrategy: 'current-carousel-and-all-client-paginated-native-openings',
  extractionStrategy:
    'active-card-identities+native-description-sections+declared-application-navigation+scope-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'Current NUCSOFT careers cards publish six roles including PL/SQL & ETL Developer and Database Administrator (DBA), linked through https://nucsoft.com/openings?job=... . The reviewed native client paginates the six inline descriptions and declares role-specific application-form navigation. Every role lacks a work country and one description ends in an authored ellipsis; the company office address and applicant Current Location input do not resolve those holds.',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'nucsoft/jobs.json',
}

export default NUCSOFT_CATALOG
