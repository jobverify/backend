import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "zimyo",
  "companyName": "Zimyo",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "zimyo-recruit-public-widget",
  "companyCareerPage": "https://www.zimyo.com/about/career/",
  "jobsBoardUrl": "https://zimyo.work/recruit/careerJoblist/MQ==",
  "companyDomain": "zimyo.com",
  "countryFilter": "India",
  "paginationStrategy": "paired-public-widget-first-page-reads",
  "extractionStrategy": "publisher-bound-widget-live-roster-check",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T20:55:21.600Z",
  "verifiedPublicJobCount": 0,
  "verifiedIndiaJobCount": 0,
  "verifiedInventoryStatus": "verified-empty",
  "verificationDisposition": "verified-configured-public-roster-empty",
  "verifiedSurfaceSummary": "The official Zimyo careers page declares the Zimyo Recruit widget. Two live requests to its published organization roster both advertised zero public postings.",
  "backfillMode": "live-parser",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch02\\zimyo.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
