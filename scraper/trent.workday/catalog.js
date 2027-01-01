import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "trent",
  "companyName": "Trent",
  "adapter": "script",
  "atsPlatform": "current-first-party-successfactors-native-publication",
  "countryFilter": "India",
  "paginationStrategy": "paired-trent-search-offset-pagination",
  "extractionStrategy": "owned-corporate-handoff+paired-native-roster+verified-role-details+explicit-country",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "companyDomain": "trentlimited.com",
  "companyCareerPage": "https://trentlimited.com/pages/careers",
  "authoritativeCurrentPublication": true,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-30T14:55:30.613Z",
  "zeroResultPolicy": "evidence-required",
  "verifiedInventoryStatus": "complete-configured-india-roster",
  "verifiedJobCount": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verificationDisposition": "reviewed-configured-india-roster-with-partial-details",
  "verifiedSurfaceSummary": "On December 30 the shared Trent board reconciled 112 listings, including all five configured Common division roles in India. Three had complete descriptions. The Customer Analytics and Information Technology pages omit their role descriptions. Customer Analytics publishes its worksite at country level.",
  "originalModulePath": "../workbookbatch10f/failClosedSentinel.js",
  "backfillMode": "workday",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
