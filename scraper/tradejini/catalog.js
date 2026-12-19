import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const TRADE_JINI_CATALOG = {
  source: 'tradejini',
  companyName: 'TradeJini',
  officialBrandName: 'Tradejini Financial Services Pvt. Ltd.',
  adapter: 'script',
  companyCareerPage: 'https://www.tradejini.com/careers',
  officialCareersPageUrl: 'https://www.tradejini.com/careers',
  officialOpenPositionsUrl: 'https://www.tradejini.com/careers/open-positions',
  companyDomain: 'tradejini.com',
  atsPlatform: 'first-party-native-open-jobs-api',
  authoritativeCurrentPublication: true,
  countryFilter: 'India',
  paginationStrategy: 'current-declared-unfiltered-open-array-plus-matching-closing-read',
  extractionStrategy: 'pinned-current-list-and-detail-controllers+native-open-inventory+full-native-details+employer-office-and-declared-map-country-corroboration+native-lifecycle-holds',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'The current first-party careers flow declares an unfiltered /api/jobs?status=open array and per-slug /api/jobs detail reads. Four full native records are reconciled. Native Bangalore locations match the current employer corporate street address and its exact declared Tradejini map place in Bengaluru, Karnataka 560011; India is corroborated as an inference while sourceNativeCountry stays null. Three roles qualify. The fourth advertises a past November 21 walk-in despite open status and remains held. Storage timestamps are preserved without inventing posting dates; lifecycle cleanup remains prohibited.',
  dryRunFile: 'tradejini/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default TRADE_JINI_CATALOG
