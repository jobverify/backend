import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "exxonmobil",
  "companyName": "ExxonMobil",
  "companyDomain": "corporate.exxonmobil.com",
  "companyCareerPage": "https://corporate.exxonmobil.com/careers",
  "adapter": "script",
  "atsPlatform": "successfactors-public-native-get",
  "countryFilter": "India",
  "paginationStrategy": "paired-declared-india-search-and-native-role-details",
  "extractionStrategy": "exxonmobil-current-first-party-search+matched-native-india-role-details",
  "parser": "runtime-verified-recruitment",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "verificationDisposition": "runtime-extracted-india-jobs",
  "verifiedSurfaceSummary": "The official Careers page declares the current SuccessFactors board. The selected India search and original role pages verify India vacancies under ExxonMobil. Wider India and company totals remain unknown.",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "authoritativeCurrentPublication": true,
  "zeroResultPolicy": "evidence-required",
  "originalModulePath": "../workbookbatch09a/failClosedSentinel.js",
  "backfillMode": "live-copy",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
