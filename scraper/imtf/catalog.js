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
  "verifiedOn": null,
  "verifiedAt": null,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "unverified",
  "officialBindingVerifiedAt": null,
  "verificationDisposition": "current-first-party-binding-reviewed",
  "remediationStatus": "native-inventory-reconciliation-implemented",
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeQualification": "per-attempt-native-membership-full-criteria-and-all-locations",
  "verifiedSurfaceSummary": "The official IMTF home and careers page link to the IMTF Workable account. Own role HTML advertises the complete native board and Markdown details. Each run reconciles native HTML identity, full Markdown and JSON criteria, every native location, final board membership, and unavailable corporate references. Corporate summary differences remain in the audit. Current configured scope and India counts are verified per attempt; static counts and whole-company totals remain unknown.",
  "bindingEvidence": {
    "verified": true,
    "officialURL": "https://imtf.com/about-us/careers/",
    "bindingMethod": "official-home-to-careers-to-native-role-account-and-declared-inventory",
    "identityEvidenceScope": "Official IMTF brand and exact native account; separate legal-entity and whole-company totals are not inferred",
    "evidenceOrigin": "current-public-first-party-response-capture",
    "checkedAt": "2026-12-06T05:18:30.930Z",
    "applicationsOpened": false
  }
},modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json')}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
