import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "ncs",
  "companyName": "NCS",
  "adapter": "script",
  "companyCareerPage": "https://www.ncs.co/careers/",
  "companyDomain": "ncs.co",
  "atsPlatform": "zwayam",
  "countryFilter": "India",
  "paginationStrategy": "paired-unfiltered-india-board-pagination",
  "extractionStrategy": "official-ncs-india-handoff+paired-native-role-and-custom-criteria",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-30T14:44:38.986Z",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "complete-configured-india-roster",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verificationDisposition": "verified-configured-india-roster",
  "verifiedSurfaceSummary": "The official NCS India careers page links to its public Zwayam board. Opening and closing reads verified all 29 advertised postings and their role-specific criteria on that board.",
  "originalModulePath": "../workbookbatch09c/failClosedSentinel.js",
  "backfillMode": "live-parser",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
