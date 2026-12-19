import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "corteva",
  "companyName": "Corteva",
  "adapter": "script",
  "atsPlatform": "eightfold-pcsx",
  "companyDomain": "corteva.com",
  "companyCareerPage": "https://careers.corteva.com/",
  "countryFilter": "India",
  "paginationStrategy": "all-unfiltered-native-search-pages-with-closing-reconciliation",
  "extractionStrategy": "official-handoff-native-detail-and-canonical-full-criteria-country-employer-reconciliation",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-06",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "observedNativeListingCount": 27,
  "observedQualifiedIndiaJobCount": 1,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verificationDisposition": "native-extraction-recovered-declared-alternative-public-board-unreconciled",
  "verifiedSurfaceSummary": "Current unfiltered PCSx pagination reconciles27 native search records at opening and closing. One own India role has complete country, employer, identity and criteria proof. The publisher also declares an alternative public Workday application board, which remains unreconciled; additional country scope is not assumed from coded workplace labels. Full source completion and cleanup remain held.",
  "backfillMode": "eightfold-pcsx",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
