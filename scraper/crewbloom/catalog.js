import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { RECRUITING_PAGE, WORKABLE_BOARD } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const checkedAt = '2026-12-30T15:24:44.010Z'

const PROVIDER_METADATA = {
  "source": "crewbloom",
  "companyName": "CrewBloom",
  "adapter": "script",
  "modulePath": path.join(currentDir, 'script.js'),
  "dryRunFile": path.join(currentDir, 'jobs.json'),
  "companyCareerPage": RECRUITING_PAGE,
  "companyDomain": "crewbloom.com",
  "atsPlatform": "workable-native-api",
  "countryFilter": "India",
  "paginationStrategy": "paired-unfiltered-workable-cursors",
  "extractionStrategy": "official-recruiting-handoff-and-native-direct-hiring",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": checkedAt,
  "verifiedPublicJobCount": null,
  "verifiedIndiaJobCount": null,
  "verifiedInventoryStatus": "complete-configured-india-roster",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "runtimeInventoryVerification": true,
  "boardIdentityVerified": true,
  "officialBindingVerifiedAt": checkedAt,
  "bindingEvidence": { verified: true, checkedAt, officialURL: RECRUITING_PAGE, matchedLinks: [WORKABLE_BOARD] },
  "latestPublicInventoryCheck": { observedAt: checkedAt, completedAt: '2026-12-30T15:24:44.023Z',
    publishedRecords: 40, directIndiaRoles: 1, indiaClientPlacements: 3, indiaTalentIntakes: 1,
    postingsWithHiddenIndiaLocations: 2, hiddenForeignPostings: 3, configuredIndiaRosterComplete: true },
  "verifiedSurfaceSummary": "Both December 30 reads of CrewBloom's public Workable board reconciled 40 published records and one direct India vacancy. Three India-associated roles are client placements and one is a talent-pool intake.",
  "backfillMode": "live-parser",
  "originalAdapter": "script",
  "originalAtsPlatform": "workbook-exact-name-sentinel",
  "originalModulePath": "../workbookbatch08/failClosedSentinel.js",
  "originalDryRunFile": "C:\\Users\\mohv\\GitHub\\jobverify_Release_26.07.04\\jobverify-backend\\scraper\\workbookbatch08\\crewbloom.jobs.json"
}

export default PROVIDER_METADATA
export { PROVIDER_METADATA }
