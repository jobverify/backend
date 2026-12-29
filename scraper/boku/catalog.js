import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "boku",
  "companyName": "Boku",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "greenhouse",
  "boardToken": "boku",
  "companyCareerPage": "https://www.boku.com/careers/",
  "companyDomain": "boku.com",
  "countryFilter": "India",
  "paginationStrategy": "matched-publisher-roster-pages-and-complete-native-feed",
  "extractionStrategy": "official-role-roster+native-greenhouse-inventory+authored-worksite-corroboration",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": 13,
  "verifiedIndiaJobCount": 0,
  "verifiedInventoryStatus": "complete-inventory",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "authoritativeCurrentPublication": true,
  "zeroResultPolicy": "evidence-required",
  "verifiedSurfaceSummary": "The December 29 employer and Greenhouse checks matched all 13 published role identities and worksites. The configured board has zero India roles, wider company vacancy totals remain unknown, and cleanup is disabled.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\boku.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
