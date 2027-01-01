import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={...{
  "source": "imtf",
  "companyName": "IMTF",
  "adapter": "script",
  "modulePath": "../imtf/script.js",
  "dryRunFile": "imtf/jobs.json",
  "catalogOverride": true,
  "atsPlatform": "official-workable-native-inventory",
  "countryFilter": "India",
  "parser": "source-specific-imtf-native-markdown",
  "normalizationProfile": "engineering-default",
  "backfillMode": "live-parser",
  "paginationStrategy": "declared-all-open-roles+all-native-locations+closing-membership",
  "extractionStrategy": "official-home-careers-handoff+declared-native-board+own-HTML-Markdown-JSON-reconciliation",
  "companyDomain": "imtf.com",
  "officialHomepageUrl": "https://imtf.com/",
  "companyCareerPage": "https://imtf.com/about-us/careers/",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T19:39:13.167Z",
  "verifiedPublicJobCount": 6,
  "verifiedIndiaJobCount": 0,
  "verifiedInventoryStatus": "verified-empty",
  "officialBindingVerifiedAt": "2026-12-29T19:39:13.167Z",
  "verificationDisposition": "verified-configured-india-roster",
  "remediationStatus": "native-and-corporate-inventory-reconciled",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeQualification": "per-attempt-native-membership-full-criteria-and-all-locations",
  "verifiedSurfaceSummary": "On 2026-12-30 the official IMTF careers page and Workable board accounted for five active Workable roles, one explicitly Swiss careers document and three unavailable Workable links. The configured roster contained zero India roles. Each run reconciles current membership and role details and verifies the state of careers-page references.",
  "bindingEvidence": {
    "verified": true,
    "officialURL": "https://imtf.com/about-us/careers/",
    "bindingMethod": "official-home-to-careers-to-native-role-account-and-declared-inventory",
    "identityEvidenceScope": "Official IMTF brand and exact native account; separate legal-entity and whole-company totals are not inferred",
    "evidenceOrigin": "current-public-first-party-response-capture",
    "checkedAt": "2026-12-29T19:39:13.167Z",
    "applicationsOpened": false
  }
},modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json')}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
