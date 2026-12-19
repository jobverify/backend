import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "trent",
  "companyName": "Trent",
  "adapter": "script",
  "atsPlatform": "current-first-party-successfactors-native-publication",
  "countryFilter": "India",
  "paginationStrategy": "reviewed-one-page-native-inventory-and-full-role-opening-closing",
  "extractionStrategy": "owned-corporate-handoff+whole-native-publication+complete-own-criteria+explicit-native-country",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "companyDomain": "trentlimited.com",
  "companyCareerPage": "https://trentlimited.com/pages/careers",
  "authoritativeCurrentPublication": true,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedOn": "2026-12-07",
  "verifiedJobCount": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verificationDisposition": "reviewed-native-extraction-with-criteria-and-scope-holds",
  "verifiedSurfaceSummary": "The current official Trent careers page delegates to careers.trentlimited.com. The reviewed native board has seven rows; three Common-division roles have complete own criteria and explicit India worksites. Four rows remain held for missing criteria, another division or unresolved workplace. Company totals, legal employing entity, complete scope, application operation and cleanup remain unqualified. The Common division does not establish Westside employment.",
  "originalModulePath": "../workbookbatch10f/failClosedSentinel.js",
  "backfillMode": "workday",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
