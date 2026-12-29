import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "klue",
  "companyName": "Klue",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "runtime-first-party-recruitment",
  "companyCareerPage": "https://klue.com/careers",
  "countryFilter": "India",
  "authoritativeCurrentPublication": true,
  "paginationStrategy": "one-public-ashby-feed-with-local-dom-pagination-and-matched-closing-read",
  "extractionStrategy": "verified-active-careers-widget+reviewed-renderer+explicit-native-primary-and-secondary-countries",
  "parser": "runtime-verified-recruitment",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "nativeObservedRecordCount": 8,
  "configuredIndiaJobCount": 0,
  "verifiedInventoryStatus": "complete-inventory",
  "verifiedSurfaceSummary": "Klue’s current Careers widget selects the reviewed renderer and exact Ashby public feed. Eight listed roles matched across opening and closing reads, all with explicit Canada or United Kingdom worksites. The configured feed verified zero India roles. Company-wide vacancy totals remain unknown.",
  "backfillMode": "current-declared-native-inventory"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
