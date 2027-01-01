import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "openprise",
  "companyName": "Openprise",
  "officialBrandName": "Openprise",
  "adapter": "script",
  "companyCareerPage": "https://www.openprisetech.com/careers",
  "companyDomain": "openprisetech.com",
  "atsPlatform": "jazzhr",
  "countryFilter": "India",
  "paginationStrategy": "single-native-board;publisher-widget-and-role-set-reconciliation;closing-recheck",
  "extractionStrategy": "official-careers-widget;matching-JazzHR-board;full-public-role-details-and-worksite-validation",
  "parser": "shared-first-party-html-collector-with-JazzHR-public-board-and-role-validation",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T20:40:13.036Z",
  "verifiedInventoryStatus": "complete-inventory",
  "zeroResultPolicy": "evidence-required",
  "verifiedPublicJobCount": 6,
  "verifiedIndiaJobCount": 3,
  "verifiedSurfaceSummary": "The official careers widget and the public JazzHR board agreed on six postings. Native descriptions and worksite data verified three India roles, including two remote listings with explicit India eligibility.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "modulePath": path.join(currentDir, 'script.js'),
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\openprise\\jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
