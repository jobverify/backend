import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const PROVIDER_METADATA = {
  "source": "eptura",
  "companyName": "Eptura",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "atsPlatform": "pinpoint-public-postings-json-and-native-JobPosting",
  "countryFilter": "India",
  "paginationStrategy": "official-unfiltered-pinpoint-feed-and-stable-recheck",
  "extractionStrategy": "native-role-identity-typed-country-matched-section-text-and-public-application-entry",
  "parser": "source-local-native-contract-with-shared-activeNativeHtml-and-inventoryEvidence",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "jobsBoardUrl": "https://eptura.pinpointhq.com/",
  "listingApiUrl": "https://eptura.pinpointhq.com/postings.json",
  "verifiedAt": "2026-12-29T19:21:02.258Z",
  "verifiedInventoryStatus": "complete-inventory",
  "zeroResultPolicy": "evidence-required",
  "lifecycleCleanupAllowed": false,
  "remediationStatus": "verified-public-india-roster",
  "runtimeQualification": "registered-public-india-roster-reconciled",
  "verifiedPublicJobCount": 7,
  "verifiedIndiaJobCount": 4,
  "verifiedSurfaceSummary": "On December 30, 2026, the registered Eptura scraper reconciled seven public Pinpoint postings and verified four in Gurugram. The public role pages and their advertised application entries matched the posting identities. The full native descriptions include the authored skills headings.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\eptura.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
