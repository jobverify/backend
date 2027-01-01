import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "nomuraindia",
  "companyName": "Nomura India",
  "officialBrandName": "Nomura",
  "adapter": "script",
  "companyCareerPage": "https://careers.nomura.com/Nomura/go/Career-Opportunities-India/9050900/",
  "companyDomain": "nomura.com",
  "atsPlatform": "successfactors-rmk-public-native",
  "countryFilter": "India",
  "paginationStrategy": "reconcile-advertised-category-ranges-and-closing-posting-membership",
  "extractionStrategy": "paired-native-category-membership+matching-India-worksite+dated-own-role-detail-and-role-bound-apply-link",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-30T14:37:21.545Z",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "complete-configured-india-roster",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "Both reads reconciled all 302 postings advertised in Nomura's India category. The scraper verified 300 India vacancies, including 266 with complete criteria and 34 with publisher placeholders. Closing role reads confirmed two hiring holds.",
  "sourceLatestLiveParsedIndiaJobs": 300,
  "latestPublicInventoryCheck": {
    "observedAt": "2026-12-30T14:35:26.204Z",
    "completedAt": "2026-12-30T14:37:21.545Z",
    "categoryPostings": 302,
    "verifiedIndiaDetails": 266,
    "verifiedPartialIndiaPostings": 34,
    "explicitHiringHolds": 2,
    "configuredIndiaRosterComplete": true
  },
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "modulePath": path.join(currentDir, 'script.js'),
  "backfillMode": "native-public-role-reader",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\nomuraindia\\jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
