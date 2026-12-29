import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "mondelezinternational",
  "companyName": "Mondelez International",
  "adapter": "script",
  "atsPlatform": "mondelez-current-native",
  "countryFilter": "India",
  "paginationStrategy": "declared-native-india-pages-and-paired-detail",
  "extractionStrategy": "current-official-program-bound-native-full-criteria",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verificationDisposition": "runtime-verified-recruitment",
  "verifiedSurfaceSummary": "Current native India query and full-detail collector; whole-company inventory remains unverified. Incomplete or changed role criteria remain held.",
  "companyCareerPage": "https://www.mondelezinternational.com/careers/",
  "companyDomain": "mondelezinternational.com",
  "sourceScopeComplete": false,
  "companyGlobalTotal": null,
  "companyIndiaTotal": null,
  "lifecycleCleanupAllowed": false,
  "backfillMode": "current-official-native",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
