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
  "verifiedOn": "2026-12-06",
  "verificationDisposition": "complete-current-public-India-inventory-verified-empty",
  "verifiedPublicJobCount": 1,
  "verifiedIndiaJobCount": 0,
  "verifiedSurfaceSummary": "The original source config targets global Chipper Cash corporate careers with an India country filter; India is not a separately declared employer. The current all-location/all-department CMS inventory has four departments, three explicit empty collections and one listed Rwanda role. Its full native detail explicitly requires Rwanda residence and retains a February 24, 2026 deadline. Complete current collection/controller/pagination and closing-census checks prove zero India roles without representing the stale foreign listing as an active vacancy. Unknown country, new India roles without a reviewed posting-date contract, additional recruitment scope, changed clients and access denials remain unresolved.",
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-pages-with-stale-same-origin-openings-fail-closed",
  "originalModulePath": "../workbookbatch06/chippercashindia.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch06\\chippercashindia.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
