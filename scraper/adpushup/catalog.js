import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "adpushup",
  "companyName": "AdPushup",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://www.adpushup.com/careers/",
  "companyDomain": "adpushup.com",
  "atsPlatform": "unqualified-first-party-hiring-context",
  "countryFilter": "India",
  "paginationStrategy": "configured-document-only",
  "extractionStrategy": "original-public-response-and-non-vacancy-hiring-context",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "officialBindingVerifiedAt": "2026-12-29T07:07:06.751Z",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "AdPushup's current careers page has an Open Positions heading and introductory hiring copy. Its reciprocal LinkedIn profile exposes general job search links. Current vacancy totals remain unknown and cleanup is held.",
  "backfillMode": "coverage-gap",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch02\\adpushup.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
