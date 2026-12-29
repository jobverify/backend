import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  "The current https://calendly.com/careers renderer links to the configured public Greenhouse feed at https://boards-api.greenhouse.io/v1/boards/calendly/jobs?content=true. The https://job-boards.greenhouse.io/calendly board and two exact role details reconcile across both passes. The configured board verified two U.S. roles and zero India roles. Company-wide totals remain unknown and cleanup is disabled."

export const CALENDLY_CATALOG = {
  source: 'calendly',
  companyName: 'Calendly',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'calendly/jobs.json',
  companyCareerPage: 'https://calendly.com/careers',
  greenhouseBoardUrl: 'https://job-boards.greenhouse.io/calendly',
  greenhouseJobsApiUrl: 'https://boards-api.greenhouse.io/v1/boards/calendly/jobs',
  companyDomain: 'calendly.com',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedInventoryStatus: 'unverified',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  zeroResultPolicy: 'evidence-required',
  authoritativeCurrentPublication: true,
  atsPlatform: 'greenhouse',
  countryFilter: 'India',
  paginationStrategy: 'complete-greenhouse-count-and-stable-snapshot',
  extractionStrategy:
    'exact-astro-program+complete-native-feed+reciprocal-board+paired-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default CALENDLY_CATALOG
