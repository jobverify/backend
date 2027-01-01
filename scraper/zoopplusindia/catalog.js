import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "zoopplusindia",
  "companyName": "ZoopPlus India",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "first-party-job-positions-api",
  "companyCareerPage": "https://www.zoop.one/career",
  "companyDomain": "zoop.one",
  "countryFilter": "India",
  "paginationStrategy": "paired-unpaginated-native-cards",
  "extractionStrategy": "verified-first-party-careers-client-and-native-cards-with-explicit-city-labels",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verificationDisposition": "published-native-role-cards-with-incomplete-details",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "Both reads of ZOOP’s native careers data reconciled ten role cards. All ten rendered on the public careers page and name Pune or Bengaluru worksites in India. The cards omit role descriptions and share an application form that returned HTTP 401. Company-wide and complete India vacancy totals remain unverified.",
  "latestPublicInventoryCheck": {
    "nativeObservedAt": "2026-12-30T08:45:27.846Z",
    "visibleRoleCards": 10,
    "observedIndiaWorksites": 10,
    "eligibleIndiaPostings": 0,
    "applicationHttpStatus": 401
  },
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-official-brand-careers-surface-fail-closed",
  "originalModulePath": "../workbookbatch06/zoopplusindia.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch06\\zoopplusindia.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
