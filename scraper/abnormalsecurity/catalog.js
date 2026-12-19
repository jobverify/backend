import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PROVIDER_METADATA as CURRENT_METADATA } from './metadata.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  ...CURRENT_METADATA,
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "countryFilter": "India",
  "paginationStrategy": "complete-corporate-list-and-ashby-response-with-closing-reconciliation",
  "extractionStrategy": "current-employer-handoff+explicit-native-countries+rendered-role-criteria+native-application-pairs",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedAt": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": null,
  "listingComplete": null,
  "sourceListingComplete": null,
  "bindingEvidence": null,
  "zeroResultPolicy": "evidence-required",
  "verifiedSurfaceSummary": "The current employer careers page publishes Ashby roles. Each run reconciles the active corporate listing, public API, explicit countries, complete selected criteria and native applications through closing reads. Runtime evidence determines completeness and counts; no company-wide total is asserted.",
  "backfillMode": "live-parser",
  "originalAdapter": null,
  "originalAtsPlatform": null,
  "originalModulePath": null,
  "originalDryRunFile": null
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
