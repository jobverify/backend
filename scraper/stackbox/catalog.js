import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "stackbox",
  "companyName": "Stackbox",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "companyCareerPage": "https://www.stackbox.xyz/company",
  "companyDomain": "stackbox.xyz",
  "atsPlatform": "official-company-site-discovery-only",
  "paginationStrategy": "public-homepage-and-exact-historical-company-declaration",
  "extractionStrategy": "original-public-company-response+scoped-redirect+vacancy-coverage-hold",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "zeroResultPolicy": "coverage-gap",
  "authoritativeCurrentPublication": true,
  "verifiedSurfaceSummary": "The current Stackbox homepage returned HTTP 200 with an access-challenge indicator. Vacancy coverage remains unknown and cleanup is disabled. The original branded company-route response is historical.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "backfillMode": "discovery-only",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-exact-name-public-company-surface",
  "originalModulePath": "../workbookbatch05/stackbox.js",
  "originalDryRunFile": null
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
