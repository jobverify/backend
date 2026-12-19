import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "snowplowanalytics",
  "companyName": "Snowplow Analytics",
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
  "originalModulePath": "../workbookbatch10b/failClosedSentinel.js",
  "backfillMode": null,
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "jobs.abven.com",
  "companyCareerPage": "https://jobs.abven.com/companies/snowplow-analytics/jobs/98614161-forward-deployed-engineer-applied-ai",
  "officialHomepageUrl": "https://jobs.abven.com/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
