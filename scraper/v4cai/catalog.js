import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "v4cai",
  "companyName": "V4C.ai",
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
  "verifiedSurfaceSummary": "Current generic first-party/native extraction is active and returns two India roles; both are currently too old to publish. Reviewed opening/closing public Workable snapshots agree on twenty vacancies, including a hidden India location and two hidden Mexico locations. Preserve the coverage gap, unknown company totals and disabled cleanup. No verified India zero, complete company inventory or rendered application operation is asserted.",
  "backfillMode": null,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\v4cai.jobs.json",
  "companyDomain": "v4c.ai",
  "companyCareerPage": "https://www.v4c.ai/",
  "officialHomepageUrl": "https://www.v4c.ai/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "verificationDisposition": "current-native-extraction-hidden-location-coverage-held",
  "remediationStatus": "reviewed-current-native-extraction-with-hidden-location-hold"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
