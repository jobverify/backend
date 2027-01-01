import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "skitai",
  "companyName": "Skit.ai",
  "officialBrandName": "Skit.ai",
  "adapter": "script",
  "companyCareerPage": "https://skit.ai/careers/",
  "companyDomain": "skit.ai",
  "atsPlatform": "keka",
  "countryFilter": "India",
  "paginationStrategy": "finite-native-embedded-and-standalone-rosters;closing-reconciliation",
  "extractionStrategy": "official-renderer;verified-Keka-tenant;reconciled-native-rows-and-public-role-details",
  "parser": "verified-first-party-keka",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T20:29:26.676Z",
  "verifiedInventoryStatus": "complete-inventory",
  "zeroResultPolicy": "evidence-required",
  "verifiedPublicJobCount": 10,
  "verifiedIndiaJobCount": 10,
  "verifiedSurfaceSummary": "Both official Skit.ai careers pages bind the same Keka tenant. The embedded and standalone feeds agreed on 10 India postings in Bengaluru and Mumbai, and all 10 matched their public job pages.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "modulePath": path.join(currentDir, 'script.js'),
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\skitai\\jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
