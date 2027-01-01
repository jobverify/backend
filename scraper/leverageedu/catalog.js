import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "leverageedu",
  "companyName": "Leverage Edu",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "leverageedu.com",
  "officialHomepageUrl": "https://leverageedu.com/",
  "companyCareerPage": "https://leverageedu.com/work-with-us/",
  "atsPlatform": "runtime-first-party-recruitment",
  "countryFilter": "India",
  "paginationStrategy": "paired-publisher-schema-and-public-feed-reads",
  "extractionStrategy": "declared-client-and-reconciled-public-role-evidence",
  "parser": "runtime-verified-recruitment",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "lastPublisherReviewOn": "2026-12-30",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "authoritativeCurrentPublication": true,
  "verifiedSurfaceSummary": "On December 30, 2026 the official Leverage Edu Careers page and its public feed agreed on five Noida, India postings dated June 6, 2023. All five linked job-detail pages returned HTTP 500 on both reads. Vacancy activation and company-wide coverage remain unverified, and cleanup is disabled.",
  "backfillMode": "sentinel",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch03/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch03\\leverageedu.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
