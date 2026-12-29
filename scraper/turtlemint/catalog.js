import path from 'node:path'
import { fileURLToPath } from 'node:url'
const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const TURTLEMINT_CATALOG = {
  source: 'turtlemint', companyName: 'Turtlemint', officialBrandName: 'Turtlemint Fintech Solutions Limited',
  exactCompanyMatchOnly: true, adapter: 'script', modulePath: path.resolve(currentDir, 'script.js'), dryRunFile: 'turtlemint/jobs.json',
  companyCareerPage: 'https://www.turtlemint.com/careers/', officialCareersPageUrl: 'https://www.turtlemint.com/careers/', companyDomain: 'turtlemint.com',
  atsPlatform: 'official-first-party-careers-no-active-openings', countryFilter: 'India', parser: 'custom-script', normalizationProfile: 'engineering-default',
  paginationStrategy: 'live-first-party-closed-visible-explicit-empty-module',
  extractionStrategy: 'fresh-first-party-careers-empty-state+closed-active-employer-module+email-only-recruiting-contact+reject-new-native-handoffs',
  inventoryVerificationPolicy: 'live-parser-evidence-required', verifiedOn: '2026-12-29', verifiedAt: '2026-12-29T06:54:26.854Z',
  verifiedPublicJobCount: 0, verifiedIndiaJobCount: 0, verifiedInventoryStatus: 'verified-empty', lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: 'On December 29, 2026 the exact Turtlemint Careers page confirmed zero active openings in two matching public responses. Its careers module offers an employer recruitment email contact and the current Google Analytics resources were reviewed. Zero applies to the verified Careers page. Wider company vacancy totals remain unknown, and cleanup is disabled.',
}
export default TURTLEMINT_CATALOG
