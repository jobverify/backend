import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "clevelandcliffs",
  "companyName": "Cleveland-Cliffs",
  "adapter": "script",
  "atsPlatform": "cws-public",
  "countryFilter": "India",
  "companyCareerPage": "https://careers.clevelandcliffs.com/",
  "nativeBoardUrl": "https://careers.clevelandcliffs.com/job-search-results/",
  "listingApiUrl": "https://jobsapi-internal.m-cloud.io/api/job",
  "paginationStrategy": "paired-author-declared-state-pages-with-overall-count-bookends",
  "extractionStrategy": "exact-publisher-and-cws-tenant+state-filter-coverage+explicit-native-worksite-country",
  "parser": "current-native-cws-state-partition",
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
