import { fileURLToPath } from 'node:url'
export const CATALOG = {
  "source": "bito",
  "companyName": "Bito",
  "adapter": "script",
  "modulePath": fileURLToPath(new URL('./script.js', import.meta.url)),
  "companyCareerPage": "https://bito.ai/careers/",
  "companyDomain": "bito.ai",
  "atsPlatform": "freshteam",
  "countryFilter": "India",
  "parser": "custom-script",
  "normalizationProfile": "engineering-default",
  "zeroResultPolicy": "evidence-required",
  "paginationStrategy": "whole-public-widget-feed+native-board+closing-all-role-reconciliation",
  "extractionStrategy": "verified-employer-widget+native-full-role-documents+explicit-work-country+publication-and-application-identity",
  "verifiedOn": "2026-12-29",
  "verifiedAt": "2026-12-29T06:22:39.855Z",
  "verifiedPublicPostingCount": null,
  "verifiedIndiaRoleCount": null,
  "verifiedInventoryStatus": "coverage-gap",
  "verificationDisposition": "current-employer-widget-with-unavailable-native-tenant",
  "verifiedSurfaceSummary": "On December 29, 2026 Bito's Careers page still declared its verified Freshteam widget. Its exact public feed and board returned the same Freshteam tenant-unavailable HTML with HTTP 200. The publisher supplied no replacement hiring scope. Current India and company-wide vacancy totals remain unknown, and cleanup is disabled."
}
export default CATALOG
