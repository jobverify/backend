import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "framer",
  "companyName": "Framer",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "first-party-public-role-pages",
  "countryFilter": "India",
  "paginationStrategy": "active-native-role-table-and-closing-listing",
  "extractionStrategy": "current-active-role-pages;preserve-native-country-and-application-uncertainty",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-06",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "zeroResultPolicy": "evidence-required",
  "verifiedSurfaceSummary": "Current nine native role cards and full descriptions are extracted. Eight Remote labels, one Amsterdam label and absent role application targets remain unresolved; runtime retains a coverage failure and cleanup hold.",
  "backfillMode": "sentinel",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\framer.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
