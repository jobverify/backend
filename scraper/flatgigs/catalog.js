import path from 'node:path'
import { fileURLToPath } from 'node:url'
const currentDir = path.dirname(fileURLToPath(import.meta.url))
const PROVIDER_METADATA = {
  source: 'flatgigs', companyName: 'Flatgigs', adapter: 'script', catalogOverride: true,
  modulePath: path.join(currentDir, 'script.js'), dryRunFile: path.join(currentDir, 'jobs.json'),
  companyCareerPage: 'https://flatgigs.com/', companyDomain: 'flatgigs.com', jobsBoardUrl: 'https://apply.workable.com/flatgigs/',
  atsPlatform: 'workable-widget-v1', countryFilter: 'India', paginationStrategy: 'public-workable-roster-and-role-worksites-with-closing-reconciliation',
  extractionStrategy: 'official-workable-account-role-worksites-and-full-india-details', parser: 'custom-script', normalizationProfile: 'engineering-default',
  backfillMode: 'live-parser', zeroResultPolicy: 'evidence-required',
  verifiedOn: '2026-12-30', verifiedAt: '2026-12-30T06:57:19.520Z',
  verifiedPublicJobCount: 12, verifiedIndiaJobCount: 2, verifiedInventoryStatus: 'complete-inventory',
  sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: 'The rendered Workable board matched both native roster reads for all 12 postings. Two postings explicitly include India and have complete role descriptions. The verification covers the Flatgigs public recruiting board.',
}
export default PROVIDER_METADATA
export { PROVIDER_METADATA }
