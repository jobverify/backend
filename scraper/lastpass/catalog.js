import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CAREERS_URL, VERIFIED_ON, VERIFIED_SURFACE_SUMMARY } from './script.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "lastpass",
  "companyName": "LastPass",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "runtime-first-party-recruitment",
  "companyCareerPage": CAREERS_URL,
  "countryFilter": "India",
  "authoritativeCurrentPublication": true,
  "paginationStrategy": "unfiltered-public-jobs-and-offices-feeds-with-matching-closing-read",
  "extractionStrategy": "verified-careers-widget+reviewed-production-renderers+reconciled-native-country-evidence",
  "parser": "runtime-verified-recruitment",
  "normalizationProfile": "engineering-default",
  "verifiedOn": VERIFIED_ON,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "nativeObservedRecordCount": 7,
  "nativeVacancyCount": 6,
  "configuredIndiaJobCount": 0,
  "verifiedInventoryStatus": "complete-inventory",
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": VERIFIED_SURFACE_SUMMARY,
  "backfillMode": "current-declared-native-inventory",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\lastpass.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
