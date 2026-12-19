import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "tricog",
  "companyName": "Tricog",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "companyCareerPage": "https://tricog.com/careers/",
  "atsPlatform": "first-party-declared-Zoho-native-widget",
  "officialBrandName": "Tricog Health Pvt. Ltd.",
  "countryFilter": "India",
  "paginationStrategy": "complete-unfiltered-native-widget-array+matching-closing-census",
  "extractionStrategy": "current-declared-widget+native-role-details+explicit-country-and-lifecycle-evidence",
  "verifiedOn": "2026-12-06",
  "verifiedSurfaceSummary": "Current corporate careers page declares the Tricog Zoho widget. Its public array contains four active India roles and two retained unpublished records. The adapter verifies current controllers, native employer, explicit India country, full criteria and native opening dates, then reconciles the closing inventory. Unknown expiry remains null; changed or incomplete records retain cleanup holds.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-resume-intake-surface",
  "originalModulePath": "../workbookbatch05/tricog.js",
  "originalDryRunFile": null
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
