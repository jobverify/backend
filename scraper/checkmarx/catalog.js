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
  "paginationStrategy": "complete-current-native-position-array-and-stable-full-recheck",
  "extractionStrategy": "current-native-company-identity-typed-country-public-status-and-full-native-content-sections",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedAt": "2026-12-29T06:16:32.691Z",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedQualifiedIndiaJobCount": 3,
  "verifiedInventoryStatus": "coverage-gap",
  "verifiedSurfaceSummary": "On December 29, 2026 the registered Checkmarx Comeet board reconciled 12 native rows. The employer Careers table and complete public role details confirmed all three Pune roles. Madrid and Rome native posts carry explicit foreign countries. Authoritative India and company-wide totals and job publication dates remain unknown, and cleanup is disabled.",
  "backfillMode": "implemented",
  "remediationStatus": "verified-registered-partial-inventory",
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\checkmarx.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
