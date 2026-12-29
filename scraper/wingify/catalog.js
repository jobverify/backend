import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "wingify",
  "companyName": "Wingify",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "verified-first-party-keka-and-teamtailor-public-inventories",
  "companyCareerPage": "https://wingify.com/company/careers/",
  "companyDomain": "wingify.com",
  "countryFilter": "India",
  "paginationStrategy": "complete-public-keka-array-and-teamtailor-board-rss-reconciliation",
  "extractionStrategy": "verified-composite-handoff+strict-public-details+explicit-country-scope+partial-inventory-evidence",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verificationDisposition": "verified-india-subset-with-unresolved-upstream-country-conflict",
  "verifiedPublicJobCount": 34,
  "verifiedIndiaJobCount": 16,
  "sourceListingComplete": false,
  "sourceScopeComplete": false,
  "authoritativeCurrentPublication": true,
  "lifecycleCleanupAllowed": false,
  "unresolvedJobIds": ["149453", "147515", "143738"],
  "verifiedSurfaceSummary": "On December 29, 2026, the Wingify publisher, Keka and AB Tasty Teamtailor reconciled 34 current role details. Sixteen posts have verified India worksites and five met the publication filters. Three Latin America/IN conflicts remain held. Company-wide vacancy totals remain unknown and cleanup is disabled.",
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-page-plus-public-keka-jobs-api",
  "originalModulePath": "../workbookbatch06/wingify.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch06\\wingify.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
