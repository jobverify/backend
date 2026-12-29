import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const provider = {
  source: 'mawaiinfotech',
  companyName: 'Mawai Infotech',
  officialBrandName: 'Mawai Infotech Limited',
  adapter: 'script',
  homepageUrl: 'https://www.mawai.com/',
  companyCareerPage: 'https://mawai.com/careers/',
  atsPlatform: 'official-company-careers-page',
  countryFilter: 'India',
  paginationStrategy: 'single-first-party-careers-page-validation',
  extractionStrategy:
    'canonical-careers-page+verified-career-areas+coverage-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'mawai.com',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026 the retired Mawai careers route published the active canonical https://mawai.com/careers/ link. The current page displays four career areas in a company overview. Current vacancy inventory and India and company-wide totals remain unknown, and lifecycle cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: path.resolve(currentDir, 'jobs.json'),
}

export default provider
