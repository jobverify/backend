import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SAKON_CATALOG = {
  source: 'sakon',
  companyName: 'Sakon',
  adapter: 'script',
  companyCareerPage: 'https://www.sakon.com/join-us',
  companyDomain: 'sakon.com',
  atsPlatform: 'first-party-declared-lever',
  countryFilter: 'India',
  paginationStrategy: 'complete-declared-native-array+matching-closing-inventory',
  extractionStrategy: 'current-declared-controller+full-lever-array+active-native-details+explicit-country',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'Current careers controller declares the complete Sakon Lever array; its no-data copy is a hidden filter default. The current feed has one US onsite role with matching public employer, title, location and full description. Runtime checks all current rows and a matching closing feed before qualifying the India inventory; unknown country or incomplete India criteria remains held.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default SAKON_CATALOG
