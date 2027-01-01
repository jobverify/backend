import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={...{
  "source": "epson",
  "companyName": "Epson",
  "adapter": "script",
  "atsPlatform": "first-party-regional-native-html",
  "countryFilter": "India",
  "paginationStrategy": "paired-regional-home-and-careers-role-rosters",
  "extractionStrategy": "complete-native-articles+full-description+raw-HTML+CMS-fragment-structural-accounting",
  "parser": "source-specific-epson-regional-native",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T20:06:27.987Z",
  "verifiedPublicJobCount": 2,
  "verifiedIndiaJobCount": 2,
  "verificationDisposition": "verified-configured-india-roster",
  "verifiedSurfaceSummary": "Two reads of Epson India’s regional careers page on 2026-12-30 agreed on two India vacancies, their published descriptions, location lists, and application contact.",
  "originalModulePath": "../workbookbatch10c/failClosedSentinel.js",
  "backfillMode": "live-parser",
  "modulePath": "../epson.workday/script.js",
  "dryRunFile": "epson.workday/jobs.json",
  "catalogOverride": true,
  "companyDomain": "www.epson.co.in",
  "officialHomepageUrl": "https://www.epson.co.in/",
  "companyCareerPage": "https://www.epson.co.in/careers",
  "jobsBoardUrl": "https://www.epson.co.in/careers",
  "remediationStatus": "regional-roster-and-native-role-details-reconciled",
  "officialBindingVerifiedAt": "2026-12-29T20:06:27.987Z",
  "verifiedInventoryStatus": "complete-inventory",
  "zeroResultPolicy": "evidence-required",
  "runtimeQualification": "paired-regional-handoff-role-identities-and-india-location-evidence",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "sourceObservedRegionalFullRoles": 3,
  "sourceNativeObservationCompletedAt": "2026-10-22T02:28:47.778Z",
  "bindingEvidence": {
    "verified": false,
    "checkedAt": "2026-10-22T02:28:47.778Z",
    "officialURL": "https://www.epson.co.in/careers",
    "httpStatus": 200,
    "matchedLinks": [
      "https://www.epson.co.in/",
      "https://www.epson.co.in/careers"
    ],
    "regionalHomepageRawCareersHrefs": [
      "/careers"
    ],
    "bindingMethod": "regional-home-actual-href+provisional-registered-brand-association",
    "evidenceOrigin": "sealed-original-clock-regional-research-offline-port-only",
    "identityEvidenceScope": "Regional Epson brand association only. Seiko Epson source separate; legal employer/global-company/delegated inventory unknown.",
    "globalCorporateForwardLinkProof": false,
    "seikoEpsonEquivalent": false,
    "applicationsOpened": false,
    "releaseRuling": "artifacts/full-catalog/epson-installation-release-358.json"
  },
  "sourceScopeNotes": "Regional current-vacancies HTML with full India role facts only; native mailto application remains distinct from existing saver HTTP source fallback. Runtime counts unqualified; no native publication/date/identifier invented."
},modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json')}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
