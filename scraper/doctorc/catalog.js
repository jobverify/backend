import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "doctorc",
  "companyName": "DoctorC",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://doctorc.in/jobs/",
  "companyDomain": "doctorc.in",
  "atsPlatform": "first-party-public-recruitment",
  "countryFilter": "India",
  "paginationStrategy": "current-careers-and-publisher-declared-recruiting-pages",
  "extractionStrategy": "verified-publisher-and-role-identity+explicit-india-worksite+authored-role-description",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedSurfaceSummary": "The July 30 observation identified the Current Openings at DoctorC heading. The jobs page returned HTTP 403 from this workspace on December 30, 2026. The scraper now reads the current first-party recruiting page and checks published role identity and worksite when available. Current India and company vacancy counts are unknown.",
  "backfillMode": "live-parser",
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch02\\doctorc.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
