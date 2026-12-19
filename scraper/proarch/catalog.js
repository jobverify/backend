import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "proarch",
  "companyName": "ProArch",
  "companyDomain": "proarch.com",
  "companyCareerPage": "https://www.proarch.com/career",
  "officialHomepageUrl": "https://www.proarch.com/",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "workable-native-api",
  "countryFilter": "India",
  "paginationStrategy": "unfiltered-native-cursors-and-full-closing-snapshot",
  "extractionStrategy": "current-corporate-handoff+reciprocal-native-account+counted-native-cursors+own-India-details+closing-reconciliation",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedSurfaceSummary": "Each run reconciles the current corporate careers handoff, reciprocal Workable account, unfiltered cursor inventory, own native India details and a closing snapshot. Full native models are retained and existing numeric job IDs remain stable. Company-wide totals, legal employing entity and rendered application operation remain unqualified.",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": true,
  "backfillMode": null,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\proarch.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
