import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const TAILSCALE_CATALOG = {
  source: 'tailscale',
  companyName: 'Tailscale',
  officialBrandName: 'Tailscale',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  companyCareerPage: 'https://tailscale.com/careers',
  greenhouseBoardUrl: 'https://job-boards.greenhouse.io/tailscale',
  greenhouseJobsApiUrl: 'https://boards-api.greenhouse.io/v1/boards/tailscale/jobs',
  atsPlatform: 'greenhouse',
  countryFilter: 'India',
  paginationStrategy: 'paired-current-greenhouse-roster-and-office-reads',
  extractionStrategy: 'verified-careers-client+paired-native-role-criteria+published-worksites-and-offices',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'tailscale.com',
  verifiedOn: '2026-12-29',
  verifiedInventoryStatus: 'complete-configured-board',
  authoritativeCurrentPublication: true,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The current Tailscale Careers client declares the public Greenhouse feed. Two rosters reconcile 104 roles in Canada, the United States, the United Kingdom and Singapore. The configured board verified zero India openings. Wider totals remain unknown and cleanup is disabled.',
  dryRunFile: 'tailscale/jobs.json',
}

export default TAILSCALE_CATALOG
