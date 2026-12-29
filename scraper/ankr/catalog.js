import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "ankr",
  "companyName": "Ankr",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "runtime-first-party-recruitment",
  "companyCareerPage": "https://ankr-pbc.breezy.hr/",
  "officialHomepageUrl": "https://www.ankr.com/",
  "countryFilter": "India",
  "authoritativeCurrentPublication": true,
  "paginationStrategy": "matched-first-party-handoff-and-native-breezy-board-reads",
  "extractionStrategy": "current-employer-handoff+native-English-empty-state+reviewed-portal-behavior",
  "parser": "runtime-verified-recruitment",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "configuredBreezyCount": 0,
  "verifiedInventoryStatus": "verified-empty",
  "verifiedSurfaceSummary": "Ankr’s current official Careers link declares the Ankr PBC Breezy portal. Matching publisher and portal behavior reads verify the visible English empty state and zero roles on that configured board. Wider India and company-wide vacancy totals remain unknown.",
  "backfillMode": "current-declared-native-inventory"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
