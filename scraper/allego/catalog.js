import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "allego",
  "companyName": "Allego",
  "companyDomain": "allego.com",
  "companyCareerPage": "https://www.allego.com/about/careers/",
  "officialHomepageUrl": "https://www.allego.com/",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "runtime-first-party-recruitment",
  "countryFilter": "India",
  "paginationStrategy": "bounded-current-native-inventory-with-unverified-source-scope",
  "extractionStrategy": "current-corporate-careers-and-advertised-native-account-with-country-and-description-review",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedSurfaceSummary": "The current corporate Careers page declares Allego's Greenhouse publication. Runtime discovery is implemented; incomplete worksite and remote-country evidence cannot establish a complete India inventory or a verified zero.",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "backfillMode": null,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\allego.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
