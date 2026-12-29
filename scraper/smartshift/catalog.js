import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "smartshift",
  "companyName": "Smartshift",
  "officialBrandName": "SmartShift",
  "adapter": "script",
  "companyCareerPage": "https://www.smartshiftnow.com/",
  "companyDomain": "smartshiftnow.com",
  "atsPlatform": "official-client-rendered-corporate-publisher",
  "countryFilter": "India",
  "paginationStrategy": "registered-homepage-and-declared-canonical",
  "extractionStrategy": "bounded-smartshift-publisher-and-static-recruitment-declarations",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-07-25",
  "lastPublisherReviewOn": "2026-12-29",
  "authoritativeCurrentPublication": true,
  "observedCanonicalUrl": "https://smartshiftnow.com/",
  "observedClientEntryUrl": "https://smartshiftnow.com/assets/index-C8zc_QuJ.js",
  "observedClientWorkWithUsHeading": true,
  "verifiedInventoryStatus": "coverage-gap",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "sourceScopeComplete": false,
  "sourceListingComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "The exact registered SmartShift homepage and its declared apex canonical return matching software-development publisher documents. The reviewed public client includes a Work With Us heading, with no recruiting route or link binding on that heading. India and company vacancy totals remain unknown and lifecycle cleanup is disabled.",
  "historicalVerifiedSurfaceSummary": "Verified on Saturday, July 25, 2026 that https://www.smartshiftnow.com/ was the live exact-name SmartShift public company surface reviewed for Smartshift. Local repo evidence does not establish a stable enumerable public jobs contract, so this provider stays fail-closed until SmartShift publishes a trustworthy exact-name public openings surface.",
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "modulePath": path.join(currentDir, 'script.js'),
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-exact-name-public-company-surface",
  "originalModulePath": "../workbookbatch04/smartshift.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\smartshift\\jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
