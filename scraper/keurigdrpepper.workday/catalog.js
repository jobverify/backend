import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "keurigdrpepper",
  "companyName": "Keurig Dr Pepper",
  "adapter": "script",
  "atsPlatform": "runtime-first-party-recruitment",
  "countryFilter": "India",
  "paginationStrategy": "bounded-current-native-inventory-with-publisher-supplied-india-facet",
  "extractionStrategy": "current-company-identity+advertised-native-account-or-visible-JobPosting+explicit-india-country+native-employer-and-description",
  "parser": "runtime-verified-recruitment",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verificationDisposition": "runtime-evidence-required",
  "verifiedSurfaceSummary": "Delegates to the configured generic first-party recruitment reader, which requires current employer binding and per-role country/content evidence. The ATS suffix in this module directory does not certify its current platform. Runtime extraction is implemented; complete inventory and empty results remain unverified without runtime evidence. This catalog supplies no verified vacancy counts or verification date, and does not authorize lifecycle cleanup.",
  "originalModulePath": "../workbookbatch09d/failClosedSentinel.js",
  "backfillMode": null,
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "careers.keurigdrpepper.com",
  "companyCareerPage": "https://careers.keurigdrpepper.com/en/search-jobs/St%20Louis%2C%20MO/42849/4/6252001-4398678-4407066/38x62727/-90x19789/50/0",
  "officialHomepageUrl": "https://careers.keurigdrpepper.com/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
