import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "rooter",
  "companyName": "Rooter",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "runtime-first-party-recruitment",
  "countryFilter": "India",
  "paginationStrategy": "bounded-current-native-inventory-with-publisher-supplied-india-facet",
  "extractionStrategy": "current-company-identity+advertised-native-account-or-visible-JobPosting+explicit-india-country+native-employer-and-description",
  "parser": "runtime-verified-recruitment",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedSurfaceSummary": "Delegates to the configured generic first-party recruitment reader, which requires current employer binding and per-role country/content evidence. Runtime extraction is implemented; complete inventory and empty results remain unverified without runtime evidence. This catalog supplies no verified vacancy counts or verification date, and does not authorize lifecycle cleanup.",
  "backfillMode": null,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch01/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch01\\rooter.jobs.json",
  "companyDomain": "rotorooter.com",
  "companyCareerPage": "https://www.rotorooter.com/plumbing-videos/plumbing/a-career-at-roto-rooter/",
  "officialHomepageUrl": "https://www.rotorooter.com/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
