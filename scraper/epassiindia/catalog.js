import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "epassiindia",
  "companyName": "Epassi India",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "verified-first-party-careers-page-plus-public-jobylon-embed-and-detail-pages",
  "companyCareerPage": "https://www.epassi.com/careers",
  "companyDomain": "epassi.com",
  "countryFilter": "India",
  "paginationStrategy": "verified-public-jobylon-embed",
  "extractionStrategy": "verified-first-party-careers-page+public-jobylon-embed+detail-pages+india-filter",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedAt": "2026-12-29T06:59:18.114Z",
  "verificationDisposition": "verified-public-jobylon-embed-with-unresolved-india-scope",
  "verifiedPublicJobCount": 24,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "On December 29, 2026 the current Epassi Careers page and Jobylon 2253 embedded roster matched opening and closing across 24 public positions. Twenty-three have verified non-India role scope. Requisition 398413 advertises multiple locations and supplies one Munich address and one blank address. Current India and company-wide vacancy totals remain unknown, and cleanup is disabled.",
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-page-plus-public-jobylon-embed-and-detail-pages",
  "originalModulePath": "../workbookbatch06/epassiindia.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch06\\epassiindia.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
