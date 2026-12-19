import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "claas",
  "companyName": "Claas",
  "adapter": "script",
  "atsPlatform": "successfactors-current-public-inventory",
  "countryFilter": "India",
  "paginationStrategy": "declared-unfiltered-native-pages-total-reconciliation-and-closing",
  "extractionStrategy": "official-global-handoff+native-location-country-codes+ambiguous-role-country-corroboration",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-06",
  "verifiedPublicJobCount": 187,
  "verifiedIndiaJobCount": 0,
  "verificationDisposition": "current-complete-public-inventory-with-zero-india-roles",
  "verifiedSurfaceSummary": "The current official careers page declares the global CLAAS job portal. Its native empty-keyword GET search lists 187 roles across two pages. All native location country codes are foreign; two ambiguous postal displays require matching active CLAAS Argentina role details. Complete native rows, pagination, countries and official bindings are rechecked on closing reads. Unknown countries, newly present India roles or contract changes refuse zero qualification. Locale-limited facet counts and India keyword search are not used as completeness proof.",
  "backfillMode": "workday",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
