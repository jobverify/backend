import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "arianespace",
  "companyName": "Arianespace",
  "adapter": "script",
  "atsPlatform": "teamtailor-current-public-inventory",
  "countryFilter": "India",
  "paginationStrategy": "unfiltered-native-authored-empty-with-closing-check",
  "extractionStrategy": "current-official-careers-handoff+native-employer+active-unfiltered-empty-state+stable-closing",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-06",
  "verifiedPublicJobCount": 0,
  "verifiedIndiaJobCount": 0,
  "verificationDisposition": "current-complete-public-empty-inventory",
  "verifiedSurfaceSummary": "Current official careers CTA binds talent.arianespace.com/jobs. The unfiltered native server-rendered inventory explicitly states Aucune offre pour le moment, has no vacancy or pagination handoff, and retains the same contract on closing reads. Additional active vacancies, filters, frames or recruitment handoffs fail completion. Runtime evidence qualifies the configured public inventory only; no database cleanup runs during verification.",
  "backfillMode": "workday",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
