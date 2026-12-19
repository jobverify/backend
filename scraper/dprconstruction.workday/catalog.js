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
  "verifiedOn": "2026-12-06",
  "verifiedPublicJobCount": 527,
  "verifiedIndiaJobCount": null,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verificationDisposition": "current-native-inventory-extracted-additional-location-country-unresolved",
  "verifiedSurfaceSummary": "The current official all-openings CTA and same-origin redirect bind the DPR Eightfold PCSx public inventory. The reviewed current client declares the unfiltered API and ten-row pagination. All 527 unique native records are read across 53 pages. One role, JR-16426, retains an additional Remote location whose country is empty in its current API and native JobPosting. The source preserves that explicit coverage failure and all-location evidence; no verified India zero or cleanup qualification is claimed.",
  "backfillMode": "workday",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
