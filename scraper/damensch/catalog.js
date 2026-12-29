import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "damensch",
  "companyName": "DaMENSCH",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://www.damensch.com/about-us",
  "companyDomain": "damensch.com",
  "atsPlatform": "official-company-site-discovery-only",
  "countryFilter": "India",
  "paginationStrategy": "verified-homepage-and-company-description",
  "extractionStrategy": "current-canonical-storefront+structured-publisher+company-description",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "zeroResultPolicy": "coverage-gap",
  "authoritativeCurrentPublication": true,
  "verifiedSurfaceSummary": "The current https://www.damensch.com/ storefront and https://www.damensch.com/about-us company page publish the same DaMENSCH Organization and LocalBusiness identities. The observed pages leave India and company vacancy totals unknown. Cleanup is disabled.",
  "backfillMode": "discovery-only",
  "originalAdapter": "script",
  "originalAtsPlatform": "official-company-site-no-public-careers",
  "originalModulePath": "../workbookbatch02/damensch.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch02\\damensch.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
