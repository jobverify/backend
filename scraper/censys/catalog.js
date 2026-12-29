import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "censys",
  "companyName": "Censys",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://censys.com/careers/",
  "companyDomain": "censys.com",
  "officialHomepageUrl": "https://censys.com/",
  "atsPlatform": "runtime-official-public-ats",
  "countryFilter": "India",
  "paginationStrategy": "matched-employer-role-links-and-native-board-reads",
  "extractionStrategy": "first-party-role-and-native-worksite-plus-exact-regional-role-corroboration",
  "parser": "runtime-verified-public-ats",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "zeroResultPolicy": "evidence-required",
  "authoritativeCurrentPublication": true,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "The current Censys employer and Greenhouse board agree on 27 posts. Twenty-four publish U.S. or U.S./Canada worksites, one requires Singapore, and one requires the ASEAN region. The EMEA role retains its declared region and remains held for India country scope. India and company-wide vacancy totals remain unknown, and cleanup is disabled.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\censys.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
