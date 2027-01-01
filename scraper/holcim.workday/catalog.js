import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={...{
  "source": "holcim",
  "companyName": "Holcim",
  "adapter": "script",
  "catalogOverride": true,
  "atsPlatform": "successfactors-rmk",
  "parser": "shared-bounded-native-collector+existing-RMK-microdata-parser+declared-native-tile-contract",
  "normalizationProfile": "engineering-default",
  "companyDomain": "careers.holcimgroup.com",
  "companyCareerPage": "https://careers.holcimgroup.com/",
  "jobsBoardUrl": "https://careers.holcimgroup.com/search/",
  "countryFilter": "India",
  "paginationStrategy": "all25-row-native-tiles;declared-exact-query/category-scope;native-total/unique-ID-reconciliation;closing-all-pages-recheck",
  "extractionStrategy": "owned-native-portal;corporate-backlink/tenant/employer-binding;explicit-India-locations;native-full-description/requisition/post-date/application-validation",
  "backfillMode": "live-parser",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "originalModulePath": "../workbookbatch11b/failClosedSentinel.js",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalAdapter": "script",
  "bindingEvidence": {
    "verified": true,
    "verifiedAt": "2026-10-23T01:28:49.278Z",
    "ownedNativePortal": "https://careers.holcimgroup.com/",
    "activeCorporateBacklink": "https://www.holcim.com/",
    "nativeTenant": "holcimgrou",
    "nativeEmployer": "HOLCIM Group",
    "nativeNamespace": null,
    "scriptsExecuted": false,
    "applicationsOpened": false
  },
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T20:08:17.752Z",
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": 0,
  "verifiedInventoryStatus": "verified-empty",
  "runtimeQualification": "actual-isolated-native-extraction-and-loopback-save-status-history-public-predicates-validated;positive-partial",
  "remediationStatus": "434global roles;17India listed;15GHBSdelegated;2parent-owned eligible/local saves;whole-employer/production unknown",
  "verifiedSurfaceSummary": "All 18 public group listing pages agreed on a second read. The 443 group cards included 14 India cards that exactly matched the separate GHBS category. The parent-owned India roster was empty. The October local publication results apply to that historical run.",
  "sourceScopeNotes": "The GHBS namespace owns its India postings. The group adapter reconciles those postings with the category and returns only separately owned India jobs. Native descriptions, dates, posting IDs and requisition IDs are retained. HSSA titles use native page metadata where the visible title is missing. Inventory verification applies to the configured public India roster. Lifecycle cleanup is disabled.",
  "sourceOwnershipExclusions": [
    {
      "namespace": "holcim_ghbs",
      "source": "holcimglobalhubbusinessservices",
      "reason": "registered-native-business-unit-owner;avoid-duplicate-publication"
    }
  ],
  "inventoryDelegation": {
    "verified": true,
    "verifiedAt": "2026-10-23T01:30:33.230Z",
    "sources": [
      "holcimglobalhubbusinessservices"
    ],
    "preservesChildSourceAndCompany": true,
    "evidence": {
      "url": "https://careers.holcimgroup.com/holcim_ghbs/go/Job-at-Holcim-GHBS/8823002/",
      "artifact": "artifacts/full-catalog/holcim-family-native-091/trial-001/report.json",
      "sha256": "319283cb8058aa9c7d4ea0c722c64f09b467040976792d105692bc06e6f51efd"
    }
  },
  "verificationDisposition": "verified-configured-parent-india-roster",
  "sourceLatestLiveAttemptedAt": "2026-10-23T01:28:35.765Z",
  "sourceLatestLiveCompletedAt": "2026-10-23T01:28:49.278Z",
  "sourceLatestLiveOutcome": "positive-extraction-incomplete-evidence",
  "sourceLatestLiveNativeRawRoles": 434,
  "sourceLatestLivePages": 18,
  "sourceLatestLiveOwnedIndiaJobs": 2,
  "sourceLatestLiveEligibleJobs": 2,
  "sourceLatestLiveNativeFailures": 0,
  "sourceLatestLiveHTTP200Responses": 22,
  "sourceLatestLiveDelegatedGHBSJobs": 15,
  "localPersistenceSavedJobs": 2,
  "localPersistenceRepeatInserted": 0,
  "localVisibilityExperiencedEnabled": 2,
  "localVisibilityExperiencedDisabled": 0,
  "localCityVisibility": {
    "Mumbai": 2,
    "Navi Mumbai": 0,
    "Bangalore": 0,
    "Remote": 0
  }
},modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json')}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
