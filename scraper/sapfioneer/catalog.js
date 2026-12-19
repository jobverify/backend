import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "sapfioneer",
  "companyName": "SAP Fioneer",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "workable-native-api",
  "countryFilter": "India",
  "paginationStrategy": "unfiltered-native-cursors-with-caller-budgets-and-full-closing-reconciliation",
  "extractionStrategy": "current-native-owner-redirect+official-full-board-handoff+reciprocal-account+full-native-india-details+closing-model-comparison",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedSurfaceSummary": "Recheck the native employer website careers redirect, current official #jobs full-board handoff, reciprocal Workable account, unfiltered cursors, complete own India details and a closing snapshot on every run. Caller request, detail and source-deadline limits apply. Company-wide totals, worldwide applicant eligibility, legal employer and rendered application operation remain unqualified.",
  "backfillMode": null,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\sapfioneer.jobs.json",
  "companyDomain": "sapfioneer.com",
  "companyCareerPage": "https://www.sapfioneer.com/careers/",
  "officialHomepageUrl": "https://www.sapfioneer.com/",
  "runtimeInventoryVerification": true,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verificationDisposition": "current-employer-bound-workable-cursor-inventory",
  "remediationStatus": "runtime-current-employer-bound-cursor-inventory"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
