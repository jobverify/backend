import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={...{
  "atsPlatform": "successfactors-rmk-native-html",
  "countryFilter": "India",
  "paginationStrategy": "paired-global-RMK-HTML-ranges-and-native-worksite-reconciliation",
  "extractionStrategy": "current-corporate-handoff-typed-native-addresses-grouped-secondary-India-and-full-active-JobPosting-microdata-description",
  "parser": "rmk-native-pair-with-existing-shared-listing-and-Hubbell-detail-guards",
  "normalizationProfile": "engineering-default",
  "source": "hubbell",
  "companyName": "Hubbell",
  "adapter": "script",
  "verifiedOn": "2026-12-30",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": 15,
  "verificationDisposition": "verified-configured-india-roster",
  "verifiedSurfaceSummary": "Both reads of the public Hubbell roster reconciled 611 listings across 21 pages. Native role pages confirmed India worksites and supplied complete descriptions for all 15 India postings.",
  "originalModulePath": "../workbookbatch09b/failClosedSentinel.js",
  "backfillMode": "live-parser",
  "catalogOverride": true,
  "companyDomain": "hubbell.com",
  "officialHomepageUrl": "https://www.hubbell.com/hubbell/en",
  "companyCareerPage": "https://careers.hubbell.com/search/",
  "remediationStatus": "verified-current-scoped-native-inventory",
  "officialBindingVerifiedAt": "2026-10-21T23:37:36.490Z",
  "verifiedAt": "2026-12-29T21:25:31.632Z",
  "verifiedInventoryStatus": "complete-inventory",
  "bindingEvidence": {
    "verified": true,
    "checkedAt": "2026-10-21T23:37:36.490Z",
    "officialURL": "https://www.hubbell.com/",
    "matchedLinks": [
      "https://www.hubbell.com/",
      "https://careers.hubbell.com/",
      "https://careers.hubbell.com/search/"
    ],
    "bindingMethod": "current-corporate-anchor-advertised-GET-search-active-RMK-tenant-native-paged-HTML",
    "evidenceOrigin": "anonymous-public-GET-research-and-original-clock-offline-replay",
    "identityEvidenceScope": "Current Hubbell corporate home200 identifies Hubbell Incorporated and advertises careers.hubbell.com200. One current native Chennai role200 has full JobPosting microdata description, country IN, source role URL identifier1440740000, hiringOrganization Hubbell Incorporated and source-reported dates with explicit UTC. Application anchors remain unvisited. Role source label and group EEO text do not qualify exact registered legal employer, original publication, application deadline, eligibility or complete inventory.",
    "proofFiles": [
      "proof/batch-039-get-002-hubbell-04.json",
      "proof/batch-039-get-004-hubbell-04.json",
      "proof/batch-039-get-005-hubbell-07.json",
      "proof/batch-039-web-search-001.json",
      "proof/batch-039-web-search-002.json",
      "proof/batch-039-web-search-003.json",
      "proof/batch-039-web-search-004.json",
      "proof/batch-039-parsed-005.json",
      "proof/batch-039-native-fields-002.json"
    ],
    "nativeProofArtifact": "artifacts/full-catalog/rmk-native-batch-064-065/hubbell/native-survey.json",
    "nativeClosureArtifact": "artifacts/full-catalog/rmk-native-batch-064-065/hubbell/listing-closure-001.json",
    "applicationsOpened": false
  },
  "zeroResultPolicy": "evidence-required",
  "officialRequestHomepageUrl": "https://www.hubbell.com/",
  "runtimeQualification": "current-paired-public-board-and-india-role-details",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "recruitmentCandidate": {
    "kind": "official-successfactors-rmk-public-HTML",
    "token": "Hubbell",
    "verifiedNativeURL": "https://careers.hubbell.com/search/",
    "handoffScope": "Official native public listing/full JD documents only. Application anchors retained as identity and not requested."
  },
  "sourceObservedNativeGlobalRecords": 611,
  "sourceObservedNativePages": 21,
  "sourceObservedNativeIndiaRoles": 15,
  "sourceOfflineExtractedIndiaRecords": 19,
  "sourceOfflineObservedGroupedForeignPrimaryDetails": 47,
  "sourceScopeNotes": "Qualification covers the published Hubbell roster and its native role details. Role records retain the original public IDs, application links, and any date ranges supplied by the source."
},modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json')}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
