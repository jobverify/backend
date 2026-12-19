import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "swissreindia",
  "companyName": "Swiss Re India",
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
  "originalModulePath": "../workbookbatch10f/failClosedSentinel.js",
  "backfillMode": null,
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "swissre.com",
  "companyCareerPage": "https://www.swissre.com/careers/indiatech.html?fm_li_creative_id=1185082383&li_ed=CwEAAAGfdEYnHXhrAsSjdKRdBD-hJJtXu-aAUAzhUxxHLLsV112XDsOF3ju1_bvyK7mpXWsb0FQ8qvsdNxvVrqU93f_OpLZeXiNW31UNZHxIvBGJCiw0BAKe4WqrMg&li_fat_id=d7406d30-5088-4b07-8ca6-3dca799a175a",
  "officialHomepageUrl": "https://www.swissre.com/",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
