import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "salvosoftware",
  "companyName": "Salvo Software",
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
  "verifiedSurfaceSummary": "Current generic first-party/native extraction is active. Reviewed corporate role links disagree with the public Workable inventory, including unavailable advertised role endpoints. Preserve the coverage gap, unknown totals and disabled cleanup. No verified India zero, complete company inventory or rendered application operation is asserted.",
  "backfillMode": null,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\salvosoftware.jobs.json",
  "companyDomain": "salvosoftware.com",
  "companyCareerPage": "https://www.salvosoftware.com/careers/",
  "officialHomepageUrl": "https://www.salvosoftware.com/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "verificationDisposition": "current-native-extraction-corporate-role-links-unavailable",
  "remediationStatus": "reviewed-current-native-extraction-with-publisher-inventory-conflict"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
