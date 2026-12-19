import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "navikenz",
  "companyName": "Navikenz",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "native-company-careers",
  "countryFilter": "India",
  "paginationStrategy": "current-declared-pages-and-opening-closing-reconciliation",
  "extractionStrategy": "visible-current-listed-role+matching-detail-and-application+native-city-with-inferred-country",
  "parser": "navikenz-current-native",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedSurfaceSummary": "Reads the current advertised native cards, declared pagination and full matching role descriptions. Opening and closing listings must reconcile. City-only geography remains explicitly inferred; unverified empty inventories and whole-employer lifecycle cleanup remain held.",
  "backfillMode": null,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch03/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch03\\navikenz.jobs.json",
  "companyDomain": "navikenz.com",
  "companyCareerPage": "https://navikenz.com/careers/",
  "officialHomepageUrl": "https://navikenz.com/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
