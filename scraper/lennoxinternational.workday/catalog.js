import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "lennoxinternational",
  "companyName": "Lennox International",
  "adapter": "script",
  "atsPlatform": "icims",
  "companyDomain": "lennox.com",
  "companyCareerPage": "https://www.lennox.com/in",
  "officialHomepageUrl": "https://www.lennox.com/in",
  "publisherNames": ["Lennox International"],
  "countryFilter": "India",
  "paginationStrategy": "complete-declared-India-location-facet-with-all-pages-and-closing-cohort",
  "extractionStrategy": "corporate-active-handoff-reviewed-native-iframe-own-schema-and-full-visible-criteria-with-closing-reads",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-06",
  "verifiedPublicJobCount": 25,
  "verifiedIndiaJobCount": 25,
  "sourceScopeComplete": true,
  "lifecycleCleanupAllowed": true,
  "verificationDisposition": "complete-current-configured-public-India-inventory",
  "verifiedSurfaceSummary": "The corporate India CTA and full current native location facet select India-Chennai as the only India location. All categories and employment types are included. Both pages and all25 own native country IN, employer, identity and full-criteria models reconcile with closing reads. Scope is the configured current public India inventory; company-wide totals and legal-entity verification are not asserted.",
  "backfillMode": "icims",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
