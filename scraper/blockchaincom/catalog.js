import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { CAREERS_URL } from './currentNative.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "blockchaincom",
  "companyName": "Blockchain.com",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyDomain": "blockchain.com",
  "companyCareerPage": CAREERS_URL,
  "officialHomepageUrl": "https://www.blockchain.com/",
  "atsPlatform": "runtime-official-public-ats",
  "countryFilter": "India",
  "paginationStrategy": "matched-current-department-and-native-job-reads",
  "extractionStrategy": "verified-declared-careers-client+current-native-office-scope",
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
