import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PRAMATI_TECHNOLOGIES_CATALOG = {
  source: 'pramatitechnologies',
  companyName: 'Pramati Technologies',
  officialBrandName: 'Pramati',
  adapter: 'script',
  homepageUrl: 'https://pramati.com/',
  companyCareerPage: 'https://pramati.com/careers/',
  linkedCareersBoardUrl: 'https://recruitcareers.zappyhire.com/pramati',
  companyDomain: 'pramati.com',
  atsPlatform: 'first-party-homepage-plus-opaque-linked-zappyhire-board',
  countryFilter: 'India',
  paginationStrategy: 'homepage-link-plus-missing-careers-route-plus-opaque-zappyhire-shell',
  extractionStrategy:
    'verified-homepage-careers-link+verified-404-careers-route+verified-opaque-zappyhire-shell+fail-closed-sentinel',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-30',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'On December 30, 2026 https://pramati.com/ linked to https://recruitcareers.zappyhire.com/pramati. The first-party https://pramati.com/careers/ route returned HTTP 404. The Zappyhire careers shell loaded, and its public tenant configuration and vacancy filters returned HTTP 404. India and company vacancy counts remain unverified.',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'pramatitechnologies/jobs.json',
}

export default PRAMATI_TECHNOLOGIES_CATALOG
