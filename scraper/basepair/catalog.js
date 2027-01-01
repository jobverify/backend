import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "basepair",
  "companyName": "Basepair",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "freshteam-public-widget",
  "companyCareerPage": "https://www.basepairtech.com/careers/",
  "jobsBoardUrl": "https://basepairtech.freshteam.com/jobs",
  "jobsFeedUrl": "https://basepairtech.freshteam.com/hire/widgets/jobs.json",
  "companyDomain": "basepairtech.com",
  "countryFilter": "India",
  "paginationStrategy": "paired-public-Freshteam-widget-and-portal-rosters",
  "extractionStrategy": "employer-bound-widget+native-role-details-and-explicit-remote-worksites",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-30T02:09:20.765Z",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "latestPublicInventoryCheck": {
    "observedAt": "2026-12-30T02:09:20.765Z",
    "publishedRecords": 3,
    "verifiedIndiaRoles": 1,
    "unresolvedWorksiteCount": 2,
    "publishableIndiaRoles": 0
  },
  "verifiedSurfaceSummary": "The Basepair careers widget and its public Freshteam portal agreed on three advertised roles. One role names Bengaluru, India as a preferred remote worksite. Its original 2023 posting date falls outside the publishing window. The other two remote roles omit worksites.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-empty-result",
  "originalModulePath": "../workbookbatch04/verifiedCareersEmptyState.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch02\\basepair.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
