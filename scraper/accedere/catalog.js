import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const ACCEDERE_CATALOG = {
  source: 'accedere',
  companyName: 'Accedere',
  officialBrandName: 'Accedere',
  adapter: 'script',
  companyCareerPage: 'https://accedere.io/',
  companyDomain: 'accedere.io',
  aboutPageUrl: 'https://accedere.io/about',
  contactPageUrl: 'https://accedere.io/contact',
  atsPlatform: 'official-company-site-discovery-only',
  countryFilter: 'India',
  paginationStrategy: 'homepage-and-declared-company-routes',
  extractionStrategy: 'current-company-publisher+authored-vue-navigation+vacancy-coverage-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedInventoryStatus: 'coverage-gap',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  zeroResultPolicy: 'coverage-gap',
  backfillMode: 'discovery-only',
  authoritativeCurrentPublication: true,
  verifiedSurfaceSummary:
    'The exact homepage, About and Contact routes on accedere.io publish the same current Accedere application and its company navigation. The observed publisher leaves India and company vacancy totals unknown. Cleanup is disabled.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default ACCEDERE_CATALOG
