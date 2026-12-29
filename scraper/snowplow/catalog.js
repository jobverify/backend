import { fileURLToPath } from 'node:url'
export const NATIVE_CONFIG = {
  "source": "snowplow",
  "company": "Snowplow",
  "domain": "snowplow.io",
  "careers": "https://snowplow.io/careers",
  "board": "https://snowplow.careers.hibob.com/",
  "redirectHandoff": false
}
export const CATALOG = {
  "source": "snowplow",
  "companyName": "Snowplow",
  "adapter": "script",
  "modulePath": fileURLToPath(new URL('./script.js', import.meta.url)),
  "companyCareerPage": "https://snowplow.io/careers",
  "companyDomain": "snowplow.io",
  "atsPlatform": "hibob",
  "countryFilter": "India",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "zeroResultPolicy": "evidence-required",
  "paginationStrategy": "current-public-hibob-entire-feed+closing-feed-reconciliation",
  "extractionStrategy": "declared-first-party-role-list+reviewed-public-hibob-client+finite-data-closing-reconciliation",
  "authoritativeCurrentPublication": true,
  "verifiedOn": "2026-12-29",
  "verifiedPublicPostingCount": null,
  "verifiedIndiaRoleCount": null,
  "verifiedSurfaceSummary": "On December 29, 2026 the first-party Snowplow careers page and its declared HiBob public client reconciled 13 role records through matching closing reads. The anonymous public site and roster requests used the client-declared companyIdentifier. Application criteria and wider India and company vacancy totals remain unverified, and lifecycle cleanup is disabled."
}
export default CATALOG
