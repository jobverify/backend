import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "lekconsulting",
  "companyName": "LEK Consulting",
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
  "originalModulePath": "../workbookbatch10c/failClosedSentinel.js",
  "backfillMode": null,
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "lek.tal.net",
  "companyCareerPage": "https://lek.tal.net/vx/lang-en-GB/mobile-0/appcentre-1/brand-2/candidate/so/pm/1/pl/1/opp/4121-London-Office-Summer-Associate-2027/en-GB",
  "officialHomepageUrl": "https://lek.tal.net/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
