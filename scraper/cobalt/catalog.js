import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "cobalt",
  "companyName": "Cobalt",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://www.cobalt.io/life",
  "companyDomain": "cobalt.io",
  "officialHomepageUrl": "https://cobalt.io/",
  "atsPlatform": "runtime-official-public-ats",
  "countryFilter": "India",
  "paginationStrategy": "matched-employer-and-native-board-reads",
  "extractionStrategy": "current-official-careers-binding+hosted-native-role-country-reconciliation",
  "parser": "runtime-verified-public-ats",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "authoritativeCurrentPublication": true,
  "zeroResultPolicy": "evidence-required",
  "verifiedSurfaceSummary": "The Cobalt careers page, hosted Greenhouse board and public native feed confirm five matching role identities. Three list United States worksites. Two remote roles leave their eligible countries unresolved. India and company-wide vacancy totals remain unknown, and cleanup is disabled.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\cobalt.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
