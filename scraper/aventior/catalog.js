import path from 'node:path'
import { fileURLToPath } from 'node:url'
const currentDir = path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA = {
  "source": "aventior",
  "companyName": "Aventior",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "official-company-careers",
  "companyCareerPage": "https://www.aventior.com/careers",
  "companyDomain": "aventior.com",
  "countryFilter": "India",
  "paginationStrategy": "bounded-first-party-careers-publisher",
  "extractionStrategy": "current-careers-identity-and-social-declarations",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedInventoryStatus": "coverage-gap",
  "verificationDisposition": "current-careers-publisher-with-social-links",
  "verifiedSurfaceSummary": "The current Aventior Careers page verifies its corporate identity and LinkedIn social links. Current India and company vacancy totals remain unknown.",
  "sourceScopeComplete": false,
  "sourceListingComplete": false,
  "lifecycleCleanupAllowed": false,
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-page-plus-linkedin-company-validation-and-public-jobs-search",
  "originalModulePath": "../workbookbatch06/aventior.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch06\\aventior.jobs.json",
  "zeroResultPolicy": "coverage-gap"
}
export default PROVIDER_METADATA
export { PROVIDER_METADATA }
