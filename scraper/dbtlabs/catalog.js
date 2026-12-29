import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "dbtlabs",
  "companyName": "dbt Labs",
  "companyDomain": "getdbt.com",
  "companyCareerPage": "https://www.getdbt.com/about-us/careers",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "runtime-first-party-recruitment",
  "countryFilter": "India",
  "paginationStrategy": "current-authored-roster-and-confirmed-native-single-feed",
  "extractionStrategy": "dbt-active-careers-model+fivetran-current-greenhouse+preserved-native-employer",
  "parser": "runtime-verified-recruitment",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "authoritativeCurrentPublication": true,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "zeroResultPolicy": "evidence-required",
  "remediationStatus": "runtime-extracted-india-jobs",
  "verificationDisposition": "runtime-extracted-india-jobs",
  "verifiedSurfaceSummary": "The active dbt Labs Careers roster confirms current Fivetran vacancies against the official Fivetran Greenhouse feed. Qualified records keep the original Fivetran employer. Wider vacancy totals remain unknown.",
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\dbtlabs.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
