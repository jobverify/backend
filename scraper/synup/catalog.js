import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "synup",
  "companyName": "Synup",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "companyCareerPage": "https://synup.com/careers",
  "atsPlatform": "first-party-careers-page-linkedin-handoff",
  "paginationStrategy": "exact-published-jobs-handoff-and-company-profile",
  "extractionStrategy": "current-official-active-handoff+verified-profile-redirect+vacancy-coverage-hold",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "zeroResultPolicy": "coverage-gap",
  "authoritativeCurrentPublication": true,
  "verifiedSurfaceSummary": "The official Synup Careers page declares two Jobs links to the same employer URL. That URL redirects with HTTP 301 to the verified Synup company profile. The published profile leaves India and company vacancy totals unknown. Cleanup is disabled.",
  "listingComplete": false,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "reportedTotal": null,
  "indiaFacetCount": null,
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "backfillMode": "discovery-only",
  "originalAdapter": "script",
  "originalAtsPlatform": "first-party-careers-page-linkedin-handoff",
  "originalModulePath": "../workbookbatch05/synup.js",
  "originalDryRunFile": null
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
