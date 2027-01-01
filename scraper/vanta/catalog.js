import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
export const VANTA_CATALOG = { ...{
  "source": "vanta",
  "companyName": "Vanta",
  "adapter": "script",
  "catalogOverride": true,
  "companyCareerPage": "https://www.vanta.com/company/careers",
  "companyDomain": "vanta.com",
  "atsPlatform": "ashby-native-current-corporate-client",
  "boardToken": "vanta",
  "jobsBoardUrl": "https://jobs.ashbyhq.com/vanta",
  "parser": "company-native-script",
  "countryFilter": "India",
  "normalizationProfile": "engineering-default",
  "paginationStrategy": "finite-native-api-and-board-reconciliation",
  "extractionStrategy": "all-native-role-details-primary-secondary-countries-and-closing-state",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T20:07:02.545Z",
  "sourceScopeComplete": null,
  "lifecycleCleanupAllowed": null,
  "runtimeSourceScopeVerification": true,
  "verifiedPublicJobCount": 37,
  "verifiedIndiaJobCount": 0,
  "verifiedInventoryStatus": "complete-inventory",
  "zeroResultPolicy": "evidence-required",
  "verifiedSurfaceSummary": "On 2026-12-30, Vanta’s corporate careers page and Ashby board agreed on 37 public roles and zero India roles. Each run verifies the published details and worksite countries before rechecking the roster."
}, modulePath:path.join(dir,'script.js'),dryRunFile:path.join(dir,'jobs.json') }
export default VANTA_CATALOG
