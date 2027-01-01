import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={...{
  "source": "gigamon",
  "companyName": "Gigamon",
  "adapter": "script",
  "modulePath": "../gigamon/script.js",
  "dryRunFile": "gigamon/jobs.json",
  "atsPlatform": "jobvite-native-html",
  "countryFilter": "India",
  "paginationStrategy": "official-unfiltered-jobvite-pages-with-full-opening-and-closing-reconciliation",
  "extractionStrategy": "official-corporate-careers-handoff-full-native-JobPosting-and-visible-role-country-corroboration-with-full-description-and-supplemental-disclosures",
  "parser": "source-specific-gigamon-jobvite-native-html",
  "normalizationProfile": "engineering-default",
  "catalogOverride": true,
  "companyDomain": "gigamon.com",
  "officialHomepageUrl": "https://www.gigamon.com/",
  "companyCareerPage": "https://www.gigamon.com/company/careers.html",
  "officialCareersHandoffUrl": "https://jobs.jobvite.com/gigamon",
  "jobsBoardUrl": "https://jobs.jobvite.com/gigamon",
  "verifiedOn": "2026-12-30",
  "lifecycleCleanupAllowed": false,
  "verifiedAt": "2026-12-29T19:25:29.519Z",
  "verifiedPublicJobCount": 25,
  "verifiedIndiaJobCount": 3,
  "verifiedInventoryStatus": "complete-inventory",
  "verificationDisposition": "verified-public-india-roster",
  "remediationStatus": "verified-public-india-roster",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "officialBindingVerifiedAt": "2026-10-21T23:52:53.837Z",
  "verifiedSurfaceSummary": "On December 30, 2026, the Gigamon careers handoff led to 25 public Jobvite postings. Native job details and the closing roster verified three India postings. The scraper checks explicit worksite statements independently of technical expressions.",
  "bindingEvidence": {
    "verified": true,
    "checkedAt": "2026-10-21T23:52:53.837Z",
    "officialURL": "https://www.gigamon.com/",
    "matchedLinks": [
      "https://www.gigamon.com/",
      "https://www.gigamon.com/company/careers.html",
      "https://jobs.jobvite.com/gigamon"
    ],
    "bindingMethod": "exact-anonymous-official-corporate-careers-anchor-to-Gigamon-Jobvite-tenant-and-full-role-native-model",
    "evidenceOrigin": "sealed-anonymous-public-GET-original-clock-research-and-offline-fixture-replay",
    "identityEvidenceScope": "Gigamon native employer label; registered legal employer and first-ever publication unqualified. Native public role identifier has no independently established requisition semantics.",
    "nativeProofArtifact": "artifacts/full-catalog/gigamon-native-001/research-report-001.json",
    "nativeCaptureManifest": "artifacts/full-catalog/gigamon-native-001/research-artifact-manifest-001.json",
    "applicationsOpened": false
  },
  "recruitmentCandidate": {
    "kind": "official-jobvite-public-HTML",
    "token": "gigamon",
    "verifiedNativeURL": "https://jobs.jobvite.com/gigamon",
    "handoffScope": "Advertised public board and role detail HTML only; application URLs retained unvisited."
  },
  "zeroResultPolicy": "evidence-required",
  "runtimeQualification": "registered-public-india-roster-reconciled",
  "sourceScopeComplete": false,
  "sourceObservedNativeGlobalRecords": 26,
  "sourceObservedNativeIndiaLabels": 11,
  "sourceOfflineExtractedIndiaRecords": 11,
  "sourceScopeNotes": "Native dates are source-reported assertions, publication/edit/validThrough separate; no scrape/create/edit substitution. All valid future and expired records remain available for existing unchanged eligibility/public predicates. Whole-employer scope and lifecycle cleanup remain unqualified."
},modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json')}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
