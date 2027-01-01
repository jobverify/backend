import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const PROVIDER_METADATA = { ...{
  "source": "garena",
  "companyName": "Garena",
  "adapter": "script",
  "atsPlatform": "first-party-garena-nuxt-html",
  "countryFilter": "India",
  "paginationStrategy": "all-native-serialized-jobList;SSR-first-page-and-client-page-count-corroboration",
  "extractionStrategy": "native-Nuxt-literal-IIFE;full-role-description-and-requirements;closing-inventory-check",
  "parser": "source-specific-garena-native",
  "normalizationProfile": "engineering-default",
  "verifiedOn": "2026-12-30",
  "verifiedAt": "2026-12-29T21:53:27.729Z",
  "verifiedPublicJobCount": 90,
  "verifiedIndiaJobCount": 2,
  "verificationDisposition": "verified-configured-india-roster",
  "verifiedSurfaceSummary": "The branded public careers portal listed 90 jobs in two matching inventory reads. Both Bangalore roles had full descriptions and requirements. The remote role explicitly assigns the position to Europe.",
  "originalModulePath": "../workbookbatch10f/failClosedSentinel.js",
  "backfillMode": "live-parser",
  "modulePath": "../garena.workday/script.js",
  "dryRunFile": "garena.workday/jobs.json",
  "catalogOverride": true,
  "companyDomain": "intl.garena.com",
  "officialHomepageUrl": "https://intl.garena.com/",
  "companyCareerPage": "https://careers.garena.com/global/careers",
  "jobsBoardUrl": "https://careers.garena.com/global/careers",
  "remediationStatus": "verified-current-public-india-inventory",
  "verifiedInventoryStatus": "complete-inventory",
  "zeroResultPolicy": "evidence-required",
  "runtimeQualification": "verified-brand-board-and-qualified-india-worksites",
  "sourceScopeComplete": false,
  "lifecycleCleanupAllowed": false,
  "sourceObservedSerializedRecords": 90,
  "sourceObservedLocationCandidates": 3,
  "sourceNativeObservationCompletedAt": "2026-12-29T21:53:27.729Z",
  "bindingEvidence": {
    "verified": true,
    "checkedAt": "2026-12-29T21:53:27.729Z",
    "officialBrandHandoffDocumented": true,
    "officialURL": "https://intl.garena.com/",
    "corporateAdvertisedCareersRoot": "https://careers.garena.com/",
    "canonicalHTTPSPortal": "https://careers.garena.com/global/about",
    "wholeEmployerInventoryEquivalent": false,
    "seaGroupInventoryEquivalent": false,
    "aliasesCreated": false,
    "applicationsOpened": false
  },
  "sourceScopeNotes": "Coverage applies to the advertised Garena brand portal. Location evidence comes from the published city labels and role-specific worksite statements. Publication dates, legal employer, and regional or group inventories remain unverified.",
  "sourceObservedBangaloreLocationRecords": 2
}, modulePath: path.join(dir, 'script.js'), dryRunFile: path.join(dir, 'jobs.json') };
export default PROVIDER_METADATA;
export { PROVIDER_METADATA };
