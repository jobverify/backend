import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOARD } from './currentCareers.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "vervotech",
  "companyName": "Vervotech",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "companyCareerPage": BOARD,
  "companyDomain": "vervotech.com",
  "atsPlatform": "wordpress",
  "paginationStrategy": "reconciled-public-wordpress-pagination-and-employer-cards",
  "extractionStrategy": "publisher-cards+native-post-identity-description-and-date+role-application-modal",
  "verifiedOn": "2026-12-30",
  "zeroResultPolicy": "coverage-gap",
  "verifiedInventoryStatus": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "The public careers board and WordPress job collection reconcile. The scraper requires a verified India worksite and a role-specific application control. It retains a vacancy with incomplete details when both publisher views omit the description.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-exact-name-public-company-surface",
  "originalModulePath": "../workbookbatch05/vervotech.js",
  "originalDryRunFile": null
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
