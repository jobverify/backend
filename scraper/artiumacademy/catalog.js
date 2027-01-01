import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "artiumacademy",
  "companyName": "Artium Academy",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://artiumacademy.com/careers",
  "companyDomain": "artiumacademy.com",
  "atsPlatform": "first-party-next-careers",
  "countryFilter": "India",
  "paginationStrategy": "paired-public-careers-page-reads",
  "extractionStrategy": "rendered-role-controls-and-native-next-flight-details",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "sourceLatestLiveObservedAt": "2026-12-30T04:34:54.230Z",
  "sourceObservedVacancyCount": 7,
  "verifiedSurfaceSummary": "The Artium Academy careers page listed seven published roles. All four Mumbai or Chennai roles opened directly by posting ID and showed an application email with that role in the subject. Three roles list Remote or Hybrid without a work country. The page provides no original posting dates.",
  "backfillMode": "live-parser",
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch02\\artiumacademy.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
