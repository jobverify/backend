import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "boydgaming",
  "companyName": "Boyd Gaming",
  "adapter": "script",
  "atsPlatform": "smartrecruiters",
  "countryFilter": "India",
  "companyCareerPage": "https://careers.boydgaming.com/search-jobs-by-location",
  "nativeBoardUrl": "https://careers.smartrecruiters.com/BoydGaming",
  "listingApiUrl": "https://api.smartrecruiters.com/v1/companies/BoydGaming/postings",
  "paginationStrategy": "paired-native-posting-pages-and-india-filter",
  "extractionStrategy": "exact-published-employer-board-and-stable-native-country-inventory-with-physical-worksite-checks",
  "parser": "current-native-smartrecruiters",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "verified-empty",
  "verificationDisposition": "verified-configured-public-india-roster-empty",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "backfillMode": "workday",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
