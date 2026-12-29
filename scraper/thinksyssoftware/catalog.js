import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const THINKSYS_SOFTWARE_CATALOG = {
  source: 'thinksyssoftware',
  companyName: 'Thinksys Software',
  officialBrandName: 'ThinkSys',
  adapter: 'script',
  homepageUrl: 'https://thinksys.com/',
  companyCareerPage: 'https://thinksys.com/careers/',
  companyDomain: 'thinksys.com',
  atsPlatform: 'official-first-party-job-pages',
  countryFilter: 'India',
  paginationStrategy: 'paired-first-party-careers-empty-state-verification',
  extractionStrategy: 'verified-streamed-careers-completion+scoped-public-empty-state',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026, two matching HTTP 200 responses confirmed that the canonical ThinkSys careers route renders an explicit No current openings state after its reviewed React completion. The verified empty state applies to this public careers listing. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.',
  dryRunFile: 'thinksyssoftware/jobs.json',
  modulePath: path.join(currentDir, 'script.js'),
}

export default THINKSYS_SOFTWARE_CATALOG
