import path from 'node:path'
import {fileURLToPath} from 'node:url'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA={...{
  "source": "crestdatasystems",
  "companyName": "Crest Data Systems",
  "adapter": "script",
  "atsPlatform": "wordpress-public-job-career",
  "parser": "source-local-current-advertised-public-WP-feed-and-role-bound-form",
  "companyDomain": "crestdata.ai",
  "officialHomepageUrl": "https://www.crestdata.ai/",
  "companyCareerPage": "https://www.crestdata.ai/careers/",
  "jobsBoardUrl": "https://www.crestdata.ai/careers/open-positions/",
  "countryFilter": "India",
  "normalizationProfile": "engineering-default",
  "paginationStrategy": "advertised100-public-feed-explicit-XWP-totals-pages1-final-full-feed-taxonomy-after-all-details-and-closing-authority",
  "extractionStrategy": "current-official-rebrand-and-handoff+active-client-pin+exact-role-ID-full-content+typed-office-address-country-inference+closing-native-census",
  "verifiedPublicJobCount": 8,
  "verifiedIndiaJobCount": 5,
  "verifiedOn": "2026-12-06",
  "verifiedAt": "2026-12-06T02:47:49.416Z",
  "verifiedInventoryStatus": "complete-inventory",
  "zeroResultPolicy": "evidence-required",
  "sourceScopeComplete": true,
  "boardIdentityVerified": true,
  "officialBindingVerifiedAt": "2026-12-06T02:47:49.416Z",
  "backfillMode": "live-parser",
  "originalModulePath": null,
  "originalDryRunFile": null,
  "remediationStatus": "verified-current-configured-native-inventory",
  "runtimeQualification": "verified-current-ordinary-http",
  "verificationDisposition": "complete-configured-public-inventory-and-full-native-role-criteria",
  "sourceScopeNotes": "Configured current Crest Data public board and its advertised WordPress feeds only; company-wide totals remain null. Crest Data explicitly rebranded from Crest Data Systems. The five India role countries are inferred from exact publisher office taxonomy assignments and current Ahmedabad/Pune country-bearing employer address cards; sourceNativeCountry remains null. FDE Remote is the authored work arrangement, while the publisher assigns that role to both India offices. Three native USA roles are separately excluded. Full own-role criteria and application identity are read as public data. Closing authority and final complete feeds reconcile after all details; browser execution or application submission is not required.",
  "bindingEvidence": {
    "verified": true,
    "checkedAt": "2026-12-06T02:47:49.416Z",
    "officialURL": "https://www.crestdata.ai/",
    "matchedLinks": [
      "https://www.crestdata.ai/careers/",
      "https://www.crestdata.ai/careers/open-positions/"
    ],
    "proofs": [
      {
        "file": "scraper/crestdatasystems/fixtures/configured-current-20261206.json.gz",
        "relativeTo": "backend",
        "sha256": "acf5bb14702f9ac90be043024dbba450af724e3336ca8478113fea70c8f251f7"
      }
    ],
    "bindingMethod": "current-read-only-HTTP-active-corporate-handoffs-explicit-rebrand-and-pinned-advertised-public-client"
  },
  "verifiedSurfaceSummary": "Twenty-four retained HTTP 200 response receipts establish eight configured native vacancies, five fully described India roles and three USA roles. Current full address provenance, active recruiting navigation, own-role details, closing authority and final full census agree. Resource-interrupted attempts without response receipts are preserved separately; completed receipts are replayed on continuation.",
  "verifiedJobCount": 5
},modulePath:path.join(currentDir,'script.js'),dryRunFile:path.join(currentDir,'jobs.json')}
export default PROVIDER_METADATA
export {PROVIDER_METADATA}
