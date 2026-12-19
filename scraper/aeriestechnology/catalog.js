import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AERIES_TECHNOLOGY_CATALOG = {
  source: 'aeriestechnology',
  companyName: 'Aeries Technology',
  officialBrandName: 'Aeries Technology',
  adapter: 'script',
  homepageUrl: 'https://aeriestechnology.com/',
  companyCareerPage: 'https://aeriestechnology.com/careers/',
  jobsBoardUrl: 'https://aeriestechnology.talentrecruit.com/Search/',
  atsPlatform: 'talentrecruit',
  countryFilter: 'India',
  paginationStrategy: 'current-all-jobs-local-pagination+stable-native-census+two-authority-rounds-for-empty-wrapper',
  extractionStrategy: 'official-careers-handoff+reviewed-talentrecruit-client-template-and-unfiltered-configuration+strict-native-inventory-or-bound-empty-response',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'aeriestechnology.com',
  verifiedOn: '2026-12-07',
  verifiedSurfaceSummary:
    'Verified December 7, 2026: official careers still declares the same Aeries TalentRecruit board. Its reviewed complete controller, main, template and unfiltered customisation program treat the exact successful {d:""} response as no jobs; the public browser rendered that result on initial load and an unfiltered Search. Two fresh registered authority/API rounds confirm the configured public board is empty. Company-wide totals remain unknown and lifecycle cleanup stays disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default AERIES_TECHNOLOGY_CATALOG
