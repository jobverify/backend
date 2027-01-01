import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "checkmarx",
  "companyName": "Checkmarx",
  "catalogOverride": true,
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "checkmarx.com",
  "officialHomepageUrl": "https://checkmarx.com/",
  "companyCareerPage": "https://checkmarx.com/company/careers/",
  "jobsBoardUrl": "https://www.comeet.com/jobs/checkmarx/C0.008",
  "atsPlatform": "comeet-public-native-preloads",
  "countryFilter": "India",
  "paginationStrategy": "complete-comeet-roster-recheck-and-first-party-careers-table-reconciliation",
  "extractionStrategy": "native-employer-and-role-data+official-india-position-ids+complete-native-descriptions",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T19:11:07.071Z",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedQualifiedIndiaJobCount": 3,
  "verifiedInventoryStatus": "complete-inventory",
  "verifiedSurfaceSummary": "On December 30, 2026, the Checkmarx careers page and Comeet board agreed on all three India postings, each in Pune. The corporate careers page listed ten roles, and Comeet listed two additional roles in Madrid and Rome. The adapter checks both publishers and keeps lifecycle cleanup disabled.",
  "backfillMode": "implemented",
  "remediationStatus": "verified-public-india-roster",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\checkmarx.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
