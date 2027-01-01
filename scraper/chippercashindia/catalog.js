import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "chippercashindia",
  "companyName": "Chipper Cash India",
  "officialBrandName": "Chipper Cash",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "first-party-webflow-cms-public-careers",
  "companyCareerPage": "https://www.chippercash.com/careers",
  "companyDomain": "chippercash.com",
  "countryFilter": "India",
  "paginationStrategy": "all-unfiltered-department-collections-with-pagination-change-guard-and-closing-census",
  "extractionStrategy": "current-corporate-publisher+reviewed-CMS-clients+complete-department-census+native-country-and-mandatory-residence",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "zeroResultPolicy": "evidence-required",
  "verificationDisposition": "complete-current-public-India-inventory-verified-empty",
  "verifiedPublicJobCount": 1,
  "verifiedIndiaJobCount": 0,
  "verifiedSurfaceSummary": "Chipper Cash corporate careers publishes one listed Rwanda role with a February 24, 2026 deadline. The registered reader reconciled all four department collections, checked the native residence requirement and verified zero India openings. The runtime requires fresh board evidence for each verified zero.",
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-pages-with-stale-same-origin-openings-fail-closed",
  "originalModulePath": "../workbookbatch06/chippercashindia.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch06\\chippercashindia.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
