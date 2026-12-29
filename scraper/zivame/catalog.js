import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "zivame",
  "companyName": "Zivame",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://www.zivame.com/careers",
  "blockedLegacyCareerPageUrl": "https://careers.zivame.com/",
  "companyDomain": "zivame.com",
  "atsPlatform": "official-company-careers",
  "countryFilter": "India",
  "paginationStrategy": "publisher-entry-with-exact-declared-careers-handoff",
  "extractionStrategy": "original-zivame-homepage-status+declared-official-careers-scope",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "zeroResultPolicy": "coverage-gap",
  "authoritativeCurrentPublication": true,
  "verifiedSurfaceSummary": "The exact registered Zivame homepage returned HTTP 403 with an access-challenge indicator. Recruitment coverage remains unknown and cleanup is disabled.",
  "backfillMode": "discovery-only",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-page-plus-same-origin-detail-pages",
  "originalModulePath": "../workbookbatch02/zivame.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch02\\zivame.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
