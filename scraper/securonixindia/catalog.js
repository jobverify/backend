import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "securonixindia",
  "companyName": "Securonix India",
  "officialBrandName": "Securonix",
  "adapter": "script",
  "companyCareerPage": "https://www.securonix.com/company/careers/",
  "companyDomain": "securonix.com",
  "atsPlatform": "bamboohr",
  "countryFilter": "India",
  "paginationStrategy": "unfiltered-bamboohr-embed-with-closing-roster-check",
  "extractionStrategy": "official-careers-handoff+bamboohr-native-listing-and-india-role-detail",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "The live Securonix Careers widget declares an unfiltered BambooHR board. The registered scraper reconciled 36 published postings and returned 34 with native India worksites, full descriptions, posting dates, and open role details. Company-wide totals are unqualified and lifecycle cleanup is disabled.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "modulePath": path.join(currentDir, 'script.js'),
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\securonixindia\\jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
