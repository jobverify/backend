import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "entain",
  "companyName": "Entain",
  "adapter": "script",
  "atsPlatform": "smartrecruiters-public-postings",
  "countryFilter": "India",
  "paginationStrategy": "paired-native-india-roster-and-terminal-page",
  "extractionStrategy": "active-public-native-role-detail-and-explicit-india-worksite",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T20:14:02.361Z",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": 1,
  "verifiedInventoryStatus": "complete-inventory",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verificationDisposition": "verified-configured-india-roster",
  "verifiedSurfaceSummary": "The corporate Careers link and paired SmartRecruiters reads verified one current public India role on 2026-12-30.",
  "originalModulePath": "../workbookbatch11d/failClosedSentinel.js",
  "backfillMode": "live-parser",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
