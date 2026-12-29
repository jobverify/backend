import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const FLYWEIS_TECHNOLOGY_CATALOG = {
  source: 'flyweistechnology',
  companyName: 'Flyweis Technology',
  officialBrandName: 'Flyweis Technology',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  homepageUrl: 'https://www.flyweis.technology/',
  companyCareerPage: 'https://flyweis.technology/careers',
  atsPlatform: 'first-party-server-rendered-careers',
  countryFilter: 'India',
  paginationStrategy: 'bounded-visible-native-cards-and-fresh-membership-closing',
  extractionStrategy: 'current-corporate-handoff+own-canonical+typed-schema-country+full-visible-authored-criteria+fresh-closing',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'flyweis.technology',
  verifiedOn: '2026-12-29',
  companyIndiaTotal: null,
  companyGlobalTotal: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  zeroJobEvidencePolicy: 'required',
  verifiedSurfaceSummary:
    'The official homepage declares its native careers board and registered bare-domain canonical. Both published hosts delivered matching bytes for the three ordered stylesheets. The current registered check reconciled six Noida, India role records with their full criteria and closing roster. Company-wide vacancy totals remain unknown and cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default FLYWEIS_TECHNOLOGY_CATALOG
