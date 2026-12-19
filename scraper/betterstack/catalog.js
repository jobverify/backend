import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "betterstack",
  "companyName": "Better Stack",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "first-party-public-role-pages",
  "countryFilter": "India",
  "paginationStrategy": "active-native-role-tabs-and-closing-listing",
  "extractionStrategy": "current-active-selected-role-pages;preserve-native-region-and-city-country-uncertainty",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-06",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "zeroResultPolicy": "evidence-required",
  "verifiedSurfaceSummary": "Current active role tabs and all eight full role pages are extracted. Native remote-region and alternative onsite city labels do not establish typed country coverage; runtime retains a coverage failure and cleanup hold.",
  "backfillMode": "sentinel",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\betterstack.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
