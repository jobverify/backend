import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const BIFROST_COMPANY_URL = 'https://www.bifrost.ai/company/'
export const BIFROST_DECLARED_BOARD = 'https://jobs.ashbyhq.com/bifrost'

const PROVIDER_METADATA = {
  "source": "bifrostai",
  "companyName": "Bifrost AI",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "official-company-careers",
  "companyCareerPage": BIFROST_COMPANY_URL,
  "declaredJobBoardUrl": BIFROST_DECLARED_BOARD,
  "companyDomain": "bifrost.ai",
  "countryFilter": "India",
  "paginationStrategy": "first-party-publisher-and-exact-declared-board",
  "extractionStrategy": "current-bifrost-employer-declaration+unavailable-ashby-board",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "authoritativeCurrentPublication": true,
  "zeroResultPolicy": "evidence-required",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "verifiedSurfaceSummary": "The current Bifrost company page links its exact Ashby board, which returned HTTP 404. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.",
  "backfillMode": "current-publisher-coverage-hold"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
