import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "slanglabs",
  "companyName": "Slang Labs",
  "officialBrandName": "Slang Labs",
  "adapter": "script",
  "companyCareerPage": "https://www.slanglabs.in/",
  "officialHomepageUrl": "https://www.slanglabs.in/",
  "companyDomain": "slanglabs.in",
  "atsPlatform": "official-company-site-discovery-only",
  "countryFilter": "India",
  "paginationStrategy": "unverified-public-vacancy-roster",
  "extractionStrategy": "first-party-slang-labs-employer-identity",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "verifiedSurfaceSummary": "Slang Labs Private Limited publishes its software under the slanglabs.in domain. Its public hiring roster remains unverified. The former slangapp.com source belongs to a separate English-language training company.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "modulePath": path.join(currentDir, 'script.js'),
  "backfillMode": "live-parser",
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\slanglabs\\jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
