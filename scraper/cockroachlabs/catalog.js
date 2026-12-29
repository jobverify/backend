import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "cockroachlabs",
  "companyName": "Cockroach Labs",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "greenhouse",
  "boardToken": "cockroachlabs",
  "companyCareerPage": "https://www.cockroachlabs.com/careers/open-positions/",
  "officialCareersLandingUrl": "https://www.cockroachlabs.com/careers/",
  "companyDomain": "cockroachlabs.com",
  "countryFilter": "India",
  "paginationStrategy": "matched-opening-and-closing-public-greenhouse-inventory",
  "extractionStrategy": "verified-careers-handoff+reviewed-greenhouse-client+native-worksite-and-intake-scope",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": 6,
  "verifiedIndiaJobCount": 0,
  "verifiedInventoryStatus": "complete-inventory",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "authoritativeCurrentPublication": true,
  "zeroResultPolicy": "evidence-required",
  "verifiedSurfaceSummary": "The December 29 paired Greenhouse census has six public foreign vacancies, one documented general intake, and zero configured India roles. Wider company scope remains unknown and cleanup is disabled.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\cockroachlabs.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
