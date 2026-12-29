import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "allohealth",
  "companyName": "Allo Health",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://www.allohealth.com/",
  "teamFormUrl": "https://airtable.com/app3JO79fwEz4srgJ/shrD53PpCm2BKq5O9",
  "companyDomain": "allohealth.com",
  "atsPlatform": "official-company-site-employer-profile",
  "countryFilter": "India",
  "paginationStrategy": "homepage-about-and-linked-employer-profile",
  "extractionStrategy": "company-and-reciprocal-employer-validation-with-vacancy-coverage-hold",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "lastPublisherReviewOn": "2026-12-29",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "authoritativeCurrentPublication": true,
  "verifiedSurfaceSummary": "On December 29, 2026, https://www.allohealth.com/ and https://www.allohealth.com/about identified Allo Health and both linked its general team intake and employer profile. The linked Allo Health employer profile reciprocally identified the company homepage. The three checked pages exposed no employer-specific vacancies or jobs page. Current India and wider vacancy totals remain unknown and lifecycle cleanup is disabled.",
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "official-company-site-no-public-careers",
  "originalModulePath": "../workbookbatch02/allohealth.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch02\\allohealth.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
