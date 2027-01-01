import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PERENNIAL_SYSTEMS_CATALOG = {
  source: 'perennialsystems',
  companyName: 'Perennial Systems',
  officialBrandName: 'Perennial',
  adapter: 'script',
  companyCareerPage: 'https://perennialsys.com/careers/',
  officialJobOpeningsPageUrl: 'https://perennialsys.com/job-openings',
  companyDomain: 'perennialsys.com',
  jobsBoardUrl: 'https://perennial.keka.com/careers/',
  atsPlatform: 'keka',
  countryFilter: 'India',
  paginationStrategy: 'paired-embedded-and-hosted-activity-inventory',
  extractionStrategy: 'official-openings-widget-and-public-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-29',
  verifiedAt: '2026-12-29T22:30:31.770Z',
  verifiedInventoryStatus: 'complete-inventory',
  verifiedPublicJobCount: 2,
  verifiedIndiaJobCount: 2,
  verificationDisposition: 'verified-current-published-keka-board',
  verifiedSurfaceSummary:
    'The public openings page declares the Perennial Keka widget. Both widget and hosted inventories list the same two Pune vacancies. The registered scraper verified both public descriptions and kept their original May 2025 posting dates.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'perennialsystems/jobs.json',
}

export default PERENNIAL_SYSTEMS_CATALOG
