import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SHELL_RECHARGE_SOLUTIONS_CATALOG = {
  source: 'shellrechargesolutions',
  companyName: 'Shell Recharge Solutions',
  officialBrandName: 'Shell Recharge',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  homepageUrl: 'https://shellrecharge.com/',
  companyCareerPage: 'https://shellrecharge.com/careers',
  atsPlatform: 'official-shell-group-publisher-handoff',
  countryFilter: 'India',
  paginationStrategy: 'exact-shell-recharge-careers-to-group-handoffs',
  extractionStrategy: 'current-shell-group-publisher-shell-recharge-employer-scope-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'shellrecharge.com',
  dryRunFile: 'shellrechargesolutions/jobs.json',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  authoritativeCurrentPublication: true,
  verifiedSurfaceSummary:
    'The exact Shell Recharge Careers redirects reach the official Shell Global homepage. Current Shell Recharge Solutions vacancy authority and totals remain unknown.',
}

export default SHELL_RECHARGE_SOLUTIONS_CATALOG
