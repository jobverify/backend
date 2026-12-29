import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { CAREERS_URL } from './currentNative.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "learnupon",
  "companyName": "LearnUpon",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "learnupon.com",
  "companyCareerPage": CAREERS_URL,
  "officialHomepageUrl": "https://learnupon.com/",
  "atsPlatform": "runtime-official-public-ats",
  "countryFilter": "India",
  "paginationStrategy": "matched-first-party-and-greenhouse-reads",
  "extractionStrategy": "matched-current-role-cards+reviewed-native-office-countries",
  "parser": "runtime-verified-public-ats",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-29",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "sourceScopeComplete": false,
  "authoritativeCurrentPublication": true,
  "lifecycleCleanupAllowed": false,
  "backfillMode": "live-parser",
  "zeroResultPolicy": "evidence-required"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
