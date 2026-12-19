import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "island",
  "companyName": "Island",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "own-webflow-declared-greenhouse-application",
  "countryFilter": "India",
  "paginationStrategy": "current-two-feed-merge+all-published-own-roles+closing-details+final-unfiltered-census",
  "extractionStrategy": "current-own-employer+native-workplace-scope+complete-published-criteria+declared-same-ID-application-binding",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedSurfaceSummary": "Reconciles both currently published native feeds using their declared alias and duplicate rules, all own role identities, workplaces and criteria, and a final census after closing details. Country inference is labelled; unknown or conflicting places and caller limits retain a coverage hold. Completeness applies to the configured public inventory and is established per run.",
  "backfillMode": "live-parser",
  "authoritativeCurrentPublication": true,
  "companyCareerPage": "https://www.island.io/careers",
  "scraperTimeoutMs": 240000,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\island.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
