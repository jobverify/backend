import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BOARD, CAREERS, LOCALIZED_OPENINGS, OPENINGS } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA = {
  source: 'cloverhealth',
  companyName: 'Clover Health',
  companyDomain: 'cloverhealth.com',
  companyCareerPage: CAREERS,
  officialHomepageUrl: 'https://www.cloverhealth.com/',
  localizedOpeningsUrl: LOCALIZED_OPENINGS,
  canonicalOpeningsUrl: OPENINGS,
  jobsBoardUrl: BOARD,
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
  atsPlatform: 'runtime-official-public-ats',
  countryFilter: 'India',
  normalizationProfile: 'engineering-default',
  paginationStrategy: 'matched-employer-localized-and-native-board-reads',
  extractionStrategy: 'verified-current-openings+hosted-role-worksites+native-greenhouse-roster',
  parser: 'runtime-verified-public-ats',
  zeroResultPolicy: 'evidence-required',
  backfillMode: 'live-parser',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
