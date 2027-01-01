import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BOARD, CAREERS, EMBED } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA = {
  source: 'eqtcorporation',
  companyName: 'EQT Corporation',
  adapter: 'script',
  catalogOverride: true,
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
  atsPlatform: 'greenhouse',
  boardToken: 'eqtcorporation',
  companyCareerPage: CAREERS,
  jobsBoardUrl: BOARD,
  parser: 'runtime-verified-public-ats',
  countryFilter: 'India',
  normalizationProfile: 'engineering-default',
  paginationStrategy: 'matched-employer-rendered-and-native-board-reads',
  extractionStrategy: 'current-greenhouse-roster+native-and-authored-worksites+prospect-hold',
  bindingEvidence: { verified: true, matchedLinks: [EMBED], officialCareerPage: CAREERS },
  backfillMode: 'live-parser',
  zeroResultPolicy: 'coverage-gap',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T03:44:16.941Z',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedInventoryStatus: 'coverage-gap',
  verifiedSurfaceSummary: 'The declared Greenhouse board and native feed agree on 28 posts, including one general application. Sixteen vacancies have verified United States worksites. That includes the role listed as Remote whose posted hybrid duties match its assigned Canonsburg office. Eleven worksites remain unresolved.',
  remediationStatus: 'configured-native-roster-reconciled;worksite-scope-partial',
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
