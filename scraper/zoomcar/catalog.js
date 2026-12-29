import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "zoomcar",
  "companyName": "ZoomCar",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://www.zoomcar.com/careers",
  "companyDomain": "zoomcar.com",
  "atsPlatform": "official-careers-declared-employer-handoff",
  "countryFilter": "India",
  "paginationStrategy": "paired-first-party-careers-and-exact-declared-employer-handoff",
  "extractionStrategy": "current-employer-careers-declaration-and-typed-public-jobs-access-hold",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "authoritativeCurrentPublication": true,
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "verifiedSurfaceSummary": "The exact Zoomcar Careers page now publishes an active Join Us declaration. The declared Jobs URL redirects to the authenticated Zoomcar company profile. The profile's exact named jobs link returned HTTP 429. India and company-wide totals are unknown. Evidence: reports/scraper-fixes-20261228/ZOOMCAR.md.",
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "official-company-site-no-public-careers",
  "originalModulePath": "../workbookbatch02/zoomcar.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch02\\zoomcar.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
