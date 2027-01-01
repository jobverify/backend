import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "yulu",
  "companyName": "Yulu",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "mynexthire",
  "companyCareerPage": "https://careers.yulu.bike/",
  "companyDomain": "careers.yulu.bike",
  "countryFilter": "India",
  "paginationStrategy": "single-public-mynexthire-roster-reconciled-after-qualification",
  "extractionStrategy": "first-party-mynexthire-tenant+native-candidate-links+india-worksites",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verificationDisposition": "public-india-jobs-verified-locally",
  "verifiedPublicJobCount": 11,
  "verifiedIndiaJobCount": 11,
  "verifiedSurfaceSummary": "On December 30, 2026, https://careers.yulu.bike/ embedded the public MyNextHire board at https://yulu.mynexthire.com/employer/jobs/careers. The reconciled roster listed 11 active Yulu requisitions with Bengaluru or Mumbai work addresses. The tenant declared https://yulu.careers.mynexthire.io/jd for job details and applications.",
  "backfillMode": "live-copy",
  "originalAdapter": "script",
  "originalAtsPlatform": "verified-first-party-careers-shell-with-mynexthire-handoff-and-public-listing-error-fail-closed",
  "originalModulePath": "../workbookbatch06/yulu.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch06\\yulu.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
