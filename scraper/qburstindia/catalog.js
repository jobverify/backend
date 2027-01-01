import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "qburstindia",
  "companyName": "Qburst India",
  "officialBrandName": "QBurst",
  "adapter": "script",
  "companyCareerPage": "https://www.qburst.com/en-in/company/career/",
  "companyDomain": "qburst.com",
  "atsPlatform": "official-qburst-sitemap-and-native-job-details",
  "countryFilter": "India",
  "paginationStrategy": "paired-first-party-locale-sitemaps",
  "extractionStrategy": "public-native-role-render-model-and-publication-metadata",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-30T06:22:30.316Z",
  "verifiedPublicJobCount": 16,
  "verifiedIndiaJobCount": 15,
  "verifiedInventoryStatus": "complete-inventory",
  "verificationDisposition": "verified-configured-public-roster",
  "verifiedSurfaceSummary": "The rendered QBurst board and both public locale sitemaps agreed on all 16 posting IDs and titles. The registered scraper returned 15 India roles with published descriptions and role-bound application forms. One posting lists a United States worksite. Evidence covers the configured public board.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "modulePath": path.join(currentDir, 'script.js'),
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-exact-name-public-company-surface",
  "originalModulePath": "../workbookbatch04/qburstindia.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\qburstindia\\jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
