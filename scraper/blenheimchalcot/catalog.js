import path from 'node:path'
import { fileURLToPath } from 'node:url'
const currentDir = path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA = {
  "atsPlatform": "greenhouse-primary-board-native",
  "countryFilter": "India",
  "paginationStrategy": "single-page-board-meta-total-reconciliation-and-closure-recheck",
  "extractionStrategy": "corporate-module-primary-board-public-posting-ID-full-native-role-GET-first_published",
  "parser": "shared-apiPortal-greenhouse-with-source-local-binding-country-identity-full-content-and-date-guards",
  "normalizationProfile": "engineering-default",
  "source": "blenheimchalcot",
  "companyName": "Blenheim Chalcot",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": "https://blenheimchalcot.com/careers",
  "companyDomain": "blenheimchalcot.com",
  "verifiedOn": null,
  "verifiedSurfaceSummary": "The corporate careers module advertises the primary Blenheim Chalcot Greenhouse board. The scraper checks that board for jobs in India and keeps native role descriptions and publication dates.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\blenheimchalcot.jobs.json",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "catalogOverride": true,
  "officialHomepageUrl": "https://blenheimchalcot.com/",
  "remediationStatus": "implemented-awaiting-independent-review-and-coordinated-ordinary-audit",
  "officialBindingVerifiedAt": "2026-10-20T21:45:21.873Z",
  "verifiedAt": null,
  "verifiedInventoryStatus": "unverified",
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
    "handoffScope": "The corporate careers module advertises the primary Blenheim Chalcot Greenhouse board. The scraper is scoped to that board."
  },
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "runtimeQualification": "unqualified-frozen-replay-only-no-public-increase",
  "verificationDisposition": "native-runtime-validation-required",
  "sourceObservedNativeRecords": null,
  "sourceObservedNativeIndiaLabels": null,
  "sourceOfflineExtractedUnconflictedIndiaRecords": null,
  "sourceScopeNotes": "Scraper scope covers the primary board only. Observations from that board cannot establish whole-company coverage or authorize inventory cleanup."
}
export default PROVIDER_METADATA
export { PROVIDER_METADATA }
