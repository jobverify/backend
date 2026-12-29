import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ABVEN_DIRECTORY_URL, ABVEN_NOT_FOUND_URL, ABVEN_ROOT_URL, CAREERS_URL, COMPANY, SOURCE,
  VERIFIED_ON, VERIFIED_SURFACE_SUMMARY } from './script.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": SOURCE,
  "companyName": COMPANY,
  "adapter": "script",
  "authoritativeCurrentPublication": true,
  "atsPlatform": "third-party-portfolio-job-board",
  "countryFilter": "India",
  "paginationStrategy": "exact-portfolio-role-and-declared-directory-redirects",
  "extractionStrategy": "matched-portfolio-role-redirects+exact-terminal-http-status+unverified-employer-inventory",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": VERIFIED_ON,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verificationDisposition": "runtime-unresolved",
  "verifiedSurfaceSummary": VERIFIED_SURFACE_SUMMARY,
  "originalModulePath": "../workbookbatch10b/failClosedSentinel.js",
  "backfillMode": null,
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "jobs.abven.com",
  "companyCareerPage": CAREERS_URL,
  "portfolioHomepageUrl": ABVEN_ROOT_URL,
  "portfolioDirectoryUrl": ABVEN_DIRECTORY_URL,
  "portfolioNotFoundUrl": ABVEN_NOT_FOUND_URL,
  "sourceScopeComplete": false,
  "companyIndiaTotal": null,
  "companyGlobalTotal": null,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": false,
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
