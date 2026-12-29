import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BOARD, CAREERS } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA = { ...{
  "source": "elationhealth",
  "companyName": "Elation Health",
  "adapter": "script",
  "catalogOverride": true,
  "atsPlatform": "greenhouse",
  "boardToken": "elationhealth",
  "companyCareerPage": CAREERS,
  "jobsBoardUrl": BOARD,
  "parser": "runtime-verified-public-ats",
  "countryFilter": "India",
  "normalizationProfile": "engineering-default",
  "paginationStrategy": "matched-employer-rendered-and-native-board-reads",
  "extractionStrategy": "current-declared-greenhouse-roster+authored-worksite-scopes",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "authoritativeCurrentPublication": true,
  "lifecycleCleanupAllowed": false,
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "remediationStatus": "configured-native-board-reconciled;one-unverified-worksite",
  "verifiedSurfaceSummary": "The current employer-declared Greenhouse board and feed agree on nine roles. Eight roles have explicit foreign locations. Director, Customer Services has an unresolved Remote worksite. India and company totals remain unknown and cleanup is disabled."
}, modulePath: path.join(currentDir, 'script.js'), dryRunFile: path.join(currentDir, 'jobs.json') }
export default PROVIDER_METADATA
export { PROVIDER_METADATA }
