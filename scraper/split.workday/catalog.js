import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "split",
  "companyName": "Split",
  "officialBrandName": "Split Pay",
  "adapter": "script",
  "atsPlatform": "runtime-first-party-recruitment",
  "countryFilter": "India",
  "paginationStrategy": "paired-current-first-party-careers-pages",
  "extractionStrategy": "split-pay-authored-role-cards-and-embedded-native-records",
  "parser": "runtime-verified-recruitment",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verificationDisposition": "runtime-evidence-required",
  "verifiedInventoryStatus": "coverage-gap",
  "authoritativeCurrentPublication": true,
  "verifiedSurfaceSummary": "The former Careers subdomain redirects to Split Pay’s canonical Careers page. It publishes active role cards and original job records. Wider India and company totals remain unknown.",
  "originalModulePath": "../workbookbatch10f/failClosedSentinel.js",
  "backfillMode": "live-copy",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "splitpay.com",
  "companyCareerPage": "https://splitpay.com/careers",
  "historicalCareerPage": "https://careers.splitpay.com/",
  "officialHomepageUrl": "https://splitpay.com/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
