import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "assemblyai",
  "companyName": "AssemblyAI",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "greenhouse",
  "companyCareerPage": "https://www.assemblyai.com/careers",
  "countryFilter": "India",
  "authoritativeCurrentPublication": true,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "paginationStrategy": "complete-native-array-opening-and-closing-reconciliation",
  "extractionStrategy": "verified-corporate-role-links+native-details+independent-location-and-office-evidence",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "nativeObservedRecordCount": 22,
  "unresolvedRemoteScopeCount": 3,
  "nativeOfficeCountryDisagreementCount": 5,
  "verifiedSurfaceSummary": "Current corporate and native Greenhouse inventories agree on 22 AssemblyAI roles. Public details preserve the current education fields and explicit office addresses. Five postings and office assignments give different country declarations, and three generic Remote office assignments have no country restriction. India and wider vacancy totals remain unknown, and cleanup is held.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\assemblyai.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
