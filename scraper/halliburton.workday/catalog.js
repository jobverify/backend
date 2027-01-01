import path from 'node:path'
import { fileURLToPath } from 'node:url'
const currentDir = path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA = {
  "atsPlatform": "halliburton-talentbrew-official-native-html",
  "countryFilter": "India",
  "paginationStrategy": "paired-india-facet-pages-and-native-posting-id-reconciliation",
  "extractionStrategy": "official-india-roster+complete-role-details+sap-application-identity+cross-publisher-worksite-reconciliation",
  "parser": "source-local-active-HTML-guards-with-shared-apiPortal-in-memory-record-mapper",
  "normalizationProfile": "engineering-default",
  "source": "halliburton",
  "companyName": "Halliburton",
  "adapter": "script",
  "companyCareerPage": "https://careers.halliburton.com/search-jobs",
  "companyDomain": "halliburton.com",
  "verifiedOn": "2027-01-01",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "catalogOverride": true,
  "officialHomepageUrl": "https://www.halliburton.com/",
  "remediationStatus": "verified-configured-india-roster",
  "officialBindingVerifiedAt": "2026-10-21T22:58:00.536Z",
  "verifiedAt": "2027-01-01T13:16:29.986Z",
  "verifiedInventoryStatus": "complete-configured-india-roster",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch09a/failClosedSentinel.js",
  "verifiedSurfaceSummary": "The January 1 registered run reconciled both India roster pages on opening and closing and returned all 29 postings with complete details. Both official publishers give requisition 209986 the same Bengaluru office. A separate Oslo requisition corroborates the shared team overview. Eighteen roles met the current publishing filters.",
  "bindingEvidence": {
    "verified": true,
    "checkedAt": "2026-10-21T23:02:54.252Z",
    "officialURL": "https://www.halliburton.com/",
    "httpStatus": 200,
    "matchedLinks": [
      "https://careers.halliburton.com/",
      "https://careers.halliburton.com/search-jobs",
      "https://careers.halliburton.com/location/india-jobs/543/1269750/2/1",
      "https://careers.halliburton.com/location/india-jobs/543/1269750/2/2"
    ],
    "bindingMethod": "current-corporate-careers-anchor-and-advertised-native-country-page-links",
    "evidenceOrigin": "anonymous-public-GET-research-and-original-clock-offline-replay",
    "nativeProofArtifact": "artifacts/full-catalog/halliburton-native-001/research-manifest.json",
    "nativeFullDetailManifest": "artifacts/full-catalog/halliburton-native-001/native-detail-survey.json",
    "nativeClosureArtifact": "artifacts/full-catalog/halliburton-native-001/035-closure-page1.json",
    "applicationsOpened": false
  },
  "recruitmentCandidate": {
    "kind": "official-talentbrew-main-docs-successfactors-apply-handoff",
    "token": null,
    "verifiedNativeURL": "https://careers.halliburton.com/search-jobs",
    "handoffScope": "Official first-party HTML India inventory and complete main JD documents. Advertised HALprod SuccessFactors jobreqcareer links retained for application identity only; no application link visited or SAP API inferred."
  },
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeQualification": "paired-native-india-roster-with-corroborated-role-worksites",
  "latestPublicInventoryCheck": {
    "verifiedAt": "2027-01-01T13:16:29.986Z",
    "configuredIndiaPostings": 29,
    "verifiedIndiaDetails": 29,
    "eligibleIndiaRoles": 18,
    "rosterPagesRead": 4,
    "corroboratedRequisitionId": "209986",
    "rosterPostedDay": "2026-09-04",
    "mirrorPostedDay": "2026-12-29"
  },
  "verificationDisposition": "verified-configured-india-roster",
  "sourceObservedNativeRecords": 29,
  "sourceObservedGlobalDisplayedTotal": 517,
  "sourceObservedNativeIndiaLabels": 29,
  "sourceOfflineExtractedUnconflictedIndiaRecords": 28,
  "sourceScopeNotes": "The live check qualifies the advertised India roster. Worksite corroboration uses the role-specific office and matching requisition across two Halliburton publishers. The scraper retains the public roster publication day. Company-wide totals, legal employers, original publication times, and closing times remain unknown.",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}
export default PROVIDER_METADATA
export { PROVIDER_METADATA }
