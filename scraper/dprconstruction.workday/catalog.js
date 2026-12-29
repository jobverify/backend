import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "dprconstruction",
  "companyName": "DPR Construction",
  "adapter": "script",
  "atsPlatform": "eightfold-pcsx-current-public-inventory",
  "countryFilter": "India",
  "paginationStrategy": "declared-unfiltered-public-offset-search-with-total-and-identity-reconciliation",
  "extractionStrategy": "official-all-openings-handoff+reviewed-current-client+all-native-location-countries+typed-role-country-details",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": 528,
  "verifiedIndiaJobCount": null,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verificationDisposition": "current-native-inventory-extracted-additional-location-country-unresolved",
  "verifiedSurfaceSummary": "The current official all-openings declaration and same-origin redirect bind the DPR Eightfold PCSx public inventory. The reviewed current client declares the public API and ten-row pagination. The current native roster has 528 unique records across 53 pages. One role, JR-16426, retains an additional Remote location whose country is empty in its current API and native JobPosting. India and company-wide vacancy counts are unknown and lifecycle cleanup is disabled.",
  "backfillMode": "workday",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
