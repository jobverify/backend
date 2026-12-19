import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "watiio",
  "companyName": "WATI.io",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "workable-native-api",
  "countryFilter": "India",
  "paginationStrategy": "complete-workable-cursors+widget-location-reconciliation+closing-snapshot",
  "extractionStrategy": "official-wati-publisher+reviewed-authored-loader+same-native-account+full-native-criteria+explicit-countries",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedSurfaceSummary": "Current Wati homepage declares /career/. Its reviewed authored loader delegates to Workable account471279/wati-dot-i-o; the public native account reciprocates www.wati.io. Runtime reconciles the complete cursor inventory with widget worksite declarations and full India role sections, then repeats current publisher/account/inventories/details. Counts require actual runtime evidence.",
  "backfillMode": null,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\watiio.jobs.json",
  "companyDomain": "wati.io",
  "companyCareerPage": "https://www.wati.io/career/",
  "officialHomepageUrl": "https://www.wati.io/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
