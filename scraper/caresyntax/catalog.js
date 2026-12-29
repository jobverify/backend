import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "caresyntax",
  "companyName": "Caresyntax",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "official-truspera-product-publisher-handoff",
  "countryFilter": "India",
  "paginationStrategy": "exact-caresyntax-to-truspera-product-publisher",
  "extractionStrategy": "current-truspera-publisher-caresyntax-employer-scope-hold",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedSurfaceSummary": "The configured Caresyntax URL redirects to the Truspera product homepage. Truspera’s published statement describes its acquisition of product platforms. Current Caresyntax recruiting authority and vacancy totals remain unknown.",
  "backfillMode": null,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\caresyntax.jobs.json",
  "companyDomain": "caresyntax.com",
  "companyCareerPage": "https://www.caresyntax.com/contact-us",
  "officialHomepageUrl": "https://www.caresyntax.com/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "authoritativeCurrentPublication": true,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
