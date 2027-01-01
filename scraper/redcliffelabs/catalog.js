import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "redcliffelabs",
  "companyName": "Redcliffe Labs",
  "officialBrandName": "Redcliffe Labs",
  "adapter": "script",
  "companyCareerPage": "https://redcliffelabs.com/career",
  "companyDomain": "redcliffelabs.com",
  "atsPlatform": "first-party-next-careers",
  "countryFilter": "India",
  "paginationStrategy": "paired-public-careers-page-reads",
  "extractionStrategy": "native-next-page-vacancies-and-authored-posting-dates",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T21:17:37.602Z",
  "verifiedPublicJobCount": 15,
  "verifiedIndiaJobCount": 15,
  "verifiedInventoryStatus": "complete-inventory",
  "verificationDisposition": "verified-configured-india-roster",
  "verifiedSurfaceSummary": "Both reads of the Redcliffe Labs careers page reconciled 15 India vacancies. The published controller displays their original posting dates, which range from July 2024 through December 2025.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "modulePath": path.join(currentDir, 'script.js'),
  "backfillMode": "live-parser",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\redcliffelabs\\jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
