import path from 'node:path'
import { fileURLToPath } from 'node:url'
const currentDir = path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA = {
  "atsPlatform": "greenhouse",
  "countryFilter": "India",
  "paginationStrategy": "two-native-boards;meta-total-and-role-ID-reconciliation;closing-both-boards",
  "extractionStrategy": "active-corporate-module-and-two-declared-Greenhouse-boards;full-native-role-details-and-publication-dates",
  "parser": "shared-apiPortal-greenhouse-with-source-local-binding-country-identity-full-content-and-date-guards",
  "normalizationProfile": "engineering-default",
  "source": "blenheimchalcot",
  "companyName": "Blenheim Chalcot",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://blenheimchalcot.com/careers",
  "companyDomain": "blenheimchalcot.com",
  "verifiedOn": "2026-12-30",
  "verifiedSurfaceSummary": "The official careers page loads two Greenhouse boards. Both boards reconciled on a second read with 19 public postings, including five in Mumbai. Native role descriptions, worksite evidence and publication dates are preserved.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\blenheimchalcot.jobs.json",
  "verifiedPublicJobCount": 19,
  "verifiedIndiaJobCount": 5,
  "catalogOverride": true,
  "officialHomepageUrl": "https://blenheimchalcot.com/",
  "remediationStatus": "verified-configured-india-roster",
  "officialBindingVerifiedAt": "2026-10-20T21:45:21.873Z",
  "verifiedAt": "2026-12-29T20:27:03.393Z",
  "verifiedInventoryStatus": "complete-inventory",
  "bindingEvidence": {
    "verified": true,
    "checkedAt": "2026-10-21T22:29:42.887Z",
    "officialURL": "https://blenheimchalcot.com/careers",
    "httpStatus": 200,
    "matchedLinks": [
      "https://blenheimchalcot.com/hubfs/hub_generated/module_assets/1/180389540626/1742539746573/module_Job_Listings.min.js",
      "https://boards-api.greenhouse.io/v1/boards/blenheimchalcot/jobs?content=true",
      "https://boards-api.greenhouse.io/v1/boards/blenheimchalcotindia/jobs?content=true"
    ],
    "bindingMethod": "current-corporate-careers-literal-script-explicit-two-board-combinedJobs-union",
    "evidenceOrigin": "anonymous-public-GET-research-and-frozen-offline-replay",
    "nativeProofArtifact": "artifacts/full-catalog/blenheimchalcot-native-001/capture-index.json",
    "nativeClosureArtifact": "artifacts/full-catalog/blenheimchalcot-native-001/closure/capture-index.json",
    "nativeFullDetailManifest": "artifacts/full-catalog/blenheimchalcot-native-001/publication-gap-199-source-support.json",
    "applicationsOpened": false
  },
  "recruitmentCandidate": {
    "kind": "greenhouse",
    "token": "blenheimchalcot",
    "boardURL": "https://boards-api.greenhouse.io/v1/boards/blenheimchalcot/jobs?content=true",
    "verifiedNativeURL": "https://boards-api.greenhouse.io/v1/boards/blenheimchalcot/jobs?content=true",
    "handoffScope": "The official careers module loads the Blenheim Chalcot and Blenheim Chalcot India Greenhouse boards."
  },
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "runtimeQualification": "ordinary-registered-live-collection-verified",
  "verificationDisposition": "verified-configured-india-roster",
  "sourceObservedNativeRecords": 19,
  "sourceObservedNativeIndiaLabels": 5,
  "sourceOfflineExtractedUnconflictedIndiaRecords": null,
  "sourceScopeNotes": "Verification covers both Greenhouse boards loaded by the public careers page. The Senior Software Engineer posting specifies an Andheri East worksite in Mumbai. The conflicting London office assignment remains in the native evidence. Lifecycle cleanup is disabled."
}
export default PROVIDER_METADATA
export { PROVIDER_METADATA }
