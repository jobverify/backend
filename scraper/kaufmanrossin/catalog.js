import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "kaufmanrossin",
  "companyName": "Kaufman Rossin",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "runtime-first-party-recruitment",
  "countryFilter": "India",
  "paginationStrategy": "bounded-current-public-native-discovery-with-inventory-coverage-hold",
  "extractionStrategy": "current-first-party-employer-handoff+reciprocal-native-account+explicit-india-country-and-own-description",
  "parser": "runtime-verified-recruitment",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedSurfaceSummary": "Registered first-party/native extraction is active. The reviewed registered baseline returned India roles, but a subsequent complete native inventory read encountered HTTP429 and further source requests stopped. Current complete availability, company totals and verified India zero remain unqualified; preserve the coverage gap and disabled cleanup. Earlier returned jobs do not establish recovery from the current rate limit.",
  "backfillMode": null,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\kaufmanrossin.jobs.json",
  "companyDomain": "kaufmanrossin.com",
  "companyCareerPage": "https://kaufmanrossin.com/careers/",
  "officialHomepageUrl": "https://kaufmanrossin.com/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "verificationDisposition": "current-native-inventory-access-denied",
  "remediationStatus": "reviewed-current-native-rate-limit-with-coverage-hold"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
