import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "flatironhealth",
  "companyName": "Flatiron Health",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://flatiron.com/careers",
  "companyDomain": "flatiron.com",
  "officialHomepageUrl": "https://flatiron.com/",
  "atsPlatform": "runtime-official-public-ats",
  "countryFilter": "India",
  "paginationStrategy": "matched-employer-open-positions-and-native-board-reads",
  "extractionStrategy": "first-party-role-worksites-corroborated-separately-from-native-team-offices",
  "parser": "runtime-verified-public-ats",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "zeroResultPolicy": "evidence-required",
  "authoritativeCurrentPublication": true,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "The Flatiron Health Open Positions page, employer role declarations and Greenhouse board agree on 39 published posts. Exact employer role headings corroborate the public worksite wherever the native team office or preferred office needs reconciliation. The configured worksite countries are the United States, United Kingdom, Germany and Japan. India has zero configured board posts. Company-wide vacancy totals remain unknown and cleanup is disabled.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\flatironhealth.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
