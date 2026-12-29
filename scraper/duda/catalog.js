import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "duda",
  "companyName": "Duda",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://www.duda.co/careers",
  "companyDomain": "duda.co",
  "atsPlatform": "runtime-official-public-ats",
  "countryFilter": "India",
  "paginationStrategy": "matched-employer-and-greenhouse-board-reads",
  "extractionStrategy": "first-party-role-and-greenhouse-office-country-reconciliation",
  "parser": "runtime-verified-public-ats",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "authoritativeCurrentPublication": true,
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "The configured Duda careers page and its declared Greenhouse board reconciled the same one Tel Aviv role. The publisher country filter and Greenhouse office place it in Israel, with zero India roles on this board. Company-wide vacancy totals are unverified and cleanup is disabled.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\duda.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
