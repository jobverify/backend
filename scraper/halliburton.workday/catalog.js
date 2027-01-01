import path from 'node:path'
import { fileURLToPath } from 'node:url'
const currentDir = path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA = {
  "atsPlatform": "halliburton-talentbrew-official-native-html",
  "countryFilter": "India",
  "paginationStrategy": "paired-india-facet-pages-and-native-posting-id-reconciliation",
  "extractionStrategy": "current-official-corporate-careers-handoff-full-native-HTML-JobPosting-description-and-SAP-application-anchor-identity",
  "parser": "source-local-active-HTML-guards-with-shared-apiPortal-in-memory-record-mapper",
  "normalizationProfile": "engineering-default",
  "source": "halliburton",
  "companyName": "Halliburton",
  "adapter": "script",
  "companyCareerPage": "https://careers.halliburton.com/search-jobs",
  "companyDomain": "halliburton.com",
  "verifiedOn": "2026-12-30",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "catalogOverride": true,
  "officialHomepageUrl": "https://www.halliburton.com/",
  "remediationStatus": "verified-registered-india-roster-with-one-placement-hold",
  "officialBindingVerifiedAt": "2026-10-21T22:58:00.536Z",
  "verifiedAt": "2026-12-30T06:44:10.835Z",
  "verifiedInventoryStatus": "coverage-gap",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch09a/failClosedSentinel.js",
  "verifiedSurfaceSummary": "The registered scraper read all three India pages twice and returned 39 complete India roles. One posting names Bengaluru in the location fields and Oslo in its role description, leaving its worksite unresolved.",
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
  "zeroResultPolicy": "coverage-gap",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeQualification": "paired-native-india-pages-with-location-conflict-held",
  "latestPublicInventoryCheck": "Three opening and closing India pages matched 40 advertised postings. Full details verified 39 India roles. The remaining listing names Bengaluru while the role description assigns the work to Oslo.",
  "verificationDisposition": "verified-registered-partial-inventory",
  "sourceObservedNativeRecords": 29,
  "sourceObservedGlobalDisplayedTotal": 517,
  "sourceObservedNativeIndiaLabels": 29,
  "sourceOfflineExtractedUnconflictedIndiaRecords": 28,
  "sourceScopeNotes": "Bounded India country-facet enumeration reconciles29 role URLs across2 pages and fresh closure. Native HALLIBURTON recruiter label is distinct from Halliburton brand and unknown legal employer. Public100160884832/requisition209986 has Bengaluru IN structured address but explicit these-roles locally-owned engineering placement following Oslo capability statement; conservatively excluded as unresolved native placement ambiguity. All29 original requisition publication dates and closing dates remain unknown. Native datePosted is separately retained at day precision; no update/create substitution. Existing posting-date/normalizer fallback and audit-metric versus protected public-future-date predicate boundary remain explicit. Whole-employer scope, verified zero, cleanup, persistence and public visibility increases remain unqualified.",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json')
}
export default PROVIDER_METADATA
export { PROVIDER_METADATA }
