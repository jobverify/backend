import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={...{
  "atsPlatform": "first-party-next-flight-native",
  "countryFilter": "India",
  "paginationStrategy": "complete-embedded-native-payload+advertised-client-local-display-slice-contract",
  "extractionStrategy": "safe-byte-framed-Flight+exact-full-India-vacancy-and-SSR+same-role-native-identity-and-site-union",
  "parser": "source-specific-globalpayments-native",
  "normalizationProfile": "engineering-default",
  "source": "globalpayments",
  "companyName": "Global Payments",
  "adapter": "script",
  "verifiedOn": "2026-12-30",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": 28,
  "verificationDisposition": "verified-configured-india-roster",
  "verifiedSurfaceSummary": "The branded Global Payments careers homepage links to the public jobs board and corporate site. Both inventory reads reconciled 776 public posting instances and 28 India requisitions with matching native details.",
  "originalModulePath": "../workbookbatch09e/failClosedSentinel.js",
  "backfillMode": "live-parser",
  "modulePath": "../globalpayments.workday/script.js",
  "dryRunFile": "globalpayments.workday/jobs.json",
  "catalogOverride": true,
  "companyDomain": "globalpayments.com",
  "officialHomepageUrl": "https://www.globalpayments.com/",
  "companyCareerPage": "https://jobs.globalpayments.com/",
  "remediationStatus": "verified-current-public-portal-india-inventory",
  "officialBindingVerifiedAt": "2026-12-29T21:38:25.642Z",
  "verifiedAt": "2026-12-29T21:38:25.642Z",
  "verifiedInventoryStatus": "complete-inventory",
  "boardIdentityVerified": true,
  "bindingEvidence": {
    "verified": true,
    "checkedAt": "2026-12-29T21:38:25.642Z",
    "officialURL": "https://jobs.globalpayments.com/",
    "httpStatus": 200,
    "matchedLinks": [
      "https://www.globalpayments.com/",
      "https://jobs.globalpayments.com/jobs"
    ],
    "bindingMethod": "branded-careers-homepage-with-declared-public-jobs-and-corporate-links",
    "evidenceOrigin": "live-registered-read-only-inventory-run",
    "identityEvidenceScope": "Global Payments public careers board and its native India placements.",
    "applicationsOpened": false,
    "releaseRuling": "artifacts/full-catalog/globalpayments-installation-release-344.json"
  },
  "zeroResultPolicy": "evidence-required",
  "jobsBoardUrl": "https://jobs.globalpayments.com/jobs",
  "runtimeQualification": "public-portal-india-inventory-with-fresh-closing-check",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "sourceObservedNativeInstances": 673,
  "sourceObservedRawRequisitions": 457,
  "sourceObservedIndiaInstances": 35,
  "sourceOfflineSameRoleGroups": 30,
  "sourceNativeObservationStartedAt": "2026-10-22T01:15:52.596885+00:00",
  "sourceNativeObservationCompletedAt": "2026-10-22T01:15:56.375445+00:00",
  "sourceScopeNotes": "Each verified run checks the branded careers homepage, the embedded public jobs list at opening and closing, and the full role detail for every native India placement. The public listing count measures posting instances. Employer-wide coverage, legal employers, and lifecycle authority are unverified."
},modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json')}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
