import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "gcore",
  "companyName": "Gcore",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "smartrecruiters",
  "companyCareerPage": "https://gcore.com/careers",
  "companyDomain": "gcore.com",
  "countryFilter": "India",
  "authoritativeCurrentPublication": true,
  "paginationStrategy": "bounded-native-opening-detail-closing",
  "extractionStrategy": "verified-open-positions-widget+declared-public-native-feed+primary-and-additional-native-countries",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "nativeObservedRecordCount": 17,
  "configuredIndiaJobCount": 0,
  "verifiedInventoryStatus": "complete-inventory",
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "Gcore's current Open positions widget declares its public SmartRecruiters API. Matching opening and closing responses reconcile 17 public roles with nine explicit countries across the typed, rendered, and additional native location fields. The configured publisher has zero India roles. Wider vacancy totals remain unknown and cleanup is held.",
  "backfillMode": "current-declared-native-inventory",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\gcore.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
