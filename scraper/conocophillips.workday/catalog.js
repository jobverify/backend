import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "conocophillips",
  "companyName": "ConocoPhillips",
  "adapter": "script",
  "atsPlatform": "workday",
  "zeroResultPolicy": "evidence-required",
  "countryFilter": "India",
  "paginationStrategy": "paired-native-Workday-pages-or-paired-corporate-rosters-and-declared-country-filters",
  "extractionStrategy": "published-Workday-requisitions-and-role-details-with-independent-corporate-India-scope-when-Workday-access-is-limited",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-30T00:43:22.547Z",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": 0,
  "verifiedInventoryStatus": "verified-empty",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verificationDisposition": "verified-no-India-worksites-on-current-corporate-roster",
  "remediationStatus": "live-public-corporate-India-scope-verified",
  "verifiedSurfaceSummary": "The registered scraper reconciled all 23 postings on the official corporate search with five country filters and a fresh all-locations read. Every published worksite was outside India.",
  "sourceScopeNotes": "The corporate search independently verifies the public India scope during a Workday access limit. Published worksite labels must agree with the corresponding country-filtered results. If the corporate search lists a possible India role or an unresolved worksite, it cannot establish an empty India roster.",
  "latestPublicInventoryCheck": {
    "observedAt": "2026-12-30T00:43:22.547Z",
    "surface": "https://careers.conocophillips.com/job-search-results/",
    "corporateVacancies": 23,
    "countryFilters": 5,
    "indiaJobs": 0
  },
  "originalModulePath": "../workbookbatch09e/failClosedSentinel.js",
  "backfillMode": "workday",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
