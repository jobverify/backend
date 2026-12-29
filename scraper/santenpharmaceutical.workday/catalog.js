import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "santenpharmaceutical",
  "companyName": "Santen Pharmaceutical",
  "adapter": "script",
  "atsPlatform": "smartrecruiters",
  "countryFilter": "India",
  "paginationStrategy": "stable-complete-public-account-census-plus-exact-india-country-facet",
  "extractionStrategy": "corporate-and-asia-publisher-handoff+reciprocal-smartrecruiters-board+native-country-and-detail",
  "parser": "santen-public-primary-india-selection",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verificationDisposition": "runtime-native-india-selection-verified",
  "verifiedSurfaceSummary": "Verifies the primary India country selection of Santen’s linked public SmartRecruiters board at runtime. Wider remote eligibility and company vacancy counts remain unverified. Cleanup is disabled.",
  "originalModulePath": "../workbookbatch11e/failClosedSentinel.js",
  "backfillMode": null,
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "santen.com",
  "companyCareerPage": "https://www.santen.com/en/careers",
  "officialHomepageUrl": "https://www.santen.com/",
  "jobsBoardUrl": "https://careers.smartrecruiters.com/Santen",
  "authoritativeCurrentPublication": true,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
