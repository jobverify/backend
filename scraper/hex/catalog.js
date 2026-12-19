import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const HEX_CATALOG = {
  source: 'hex',
  companyName: 'Hex',
  officialBrandName: 'Hex',
  adapter: 'script',
  homepageUrl: 'https://hex.tech/',
  companyCareerPage: 'https://hex.tech/careers/',
  sampleRoleUrls: [
    'https://hex.tech/careers/software-engineer-backend-%28platform%29/',
    'https://hex.tech/careers/cloud-security-engineer/',
  ],
  atsPlatform: 'first-party-published-jobposting',
  countryFilter: 'India',
  paginationStrategy: 'paired-corporate-roles-and-declared-native-public-inventory',
  extractionStrategy: 'semantic-count+all-own-jobpostings+declared-account+native-board-and-full-feed-reconciliation+final-reads',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'hex.tech',
  scraperTimeoutMs: 360000,
  sourceScopeComplete: null,
  sourceListingComplete: null,
  lifecycleCleanupAllowed: null,
  runtimeSourceScopeVerification: true,
  zeroResultPolicy: 'evidence-required',
  companyGlobalTotal: null,
  companyIndiaTotal: null,
  verifiedOn: null,
  verifiedSurfaceSummary:
    'Reconciles all current corporate roles with the original native account declaration, public board and full native feed by identity, title, publication, criteria and explicit primary/secondary countries. Closing native inventories, corporate declarations and producer programs must agree before a configured India-empty result permits cleanup. Company-wide hiring, browser execution and application submissions are separate unasserted claims.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default HEX_CATALOG
