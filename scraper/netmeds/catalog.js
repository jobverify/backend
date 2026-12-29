import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "netmeds",
  "companyName": "Netmeds",
  "officialBrandName": "Netmeds",
  "adapter": "script",
  "companyCareerPage": "https://www.netmeds.com/",
  "companyDomain": "netmeds.com",
  "atsPlatform": "reliance-retail-rcareers-public-portal",
  "countryFilter": "India",
  "paginationStrategy": "homepage-and-declared-careers-portal",
  "extractionStrategy": "verified-career-handoff-and-exact-netmeds-business-filter",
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
  "verifiedSurfaceSummary": "On December 29, 2026 the official Netmeds homepage still declared the Reliance Retail careers portal. The public portal showed the exact Netmeds business filter. The checked pages supplied no public vacancy inventory. Current India and wider totals remain unknown and lifecycle cleanup is disabled.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "modulePath": path.join(currentDir, 'script.js'),
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-exact-name-public-company-surface",
  "originalModulePath": "../workbookbatch04/netmeds.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\netmeds\\jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
