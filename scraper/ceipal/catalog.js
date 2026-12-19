import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const CEIPAL_CATALOG = {
  source: 'ceipal',
  companyName: 'Ceipal',
  officialBrandName: 'CEIPAL',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'ceipal/jobs.json',
  companyCareerPage: 'https://www.ceipal.com/current-opening',
  officialCareersLandingUrl: 'https://www.ceipal.com/careers',
  companyDomain: 'ceipal.com',
  atsPlatform: 'first-party-current-opening-page',
  countryFilter: 'India',
  paginationStrategy: 'current-careers-handoff-native-opening-and-stable-closing',
  extractionStrategy:
    'active-native-role-sections+full-description+declared-mailto+current-office-country-corroboration',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'Current public careers links both lead to /current-opening, which publishes one Enterprise Business Development Representative with a full native description and apply@ceipal.com application. Its native location Rochester, NY is corroborated by the current employer contact page address Rochester, NY 14606 USA and structured US address. Country provenance remains office corroboration, not a role-typed country. Matching closing reads qualify the complete public inventory with zero India roles.',
}

export default CEIPAL_CATALOG
