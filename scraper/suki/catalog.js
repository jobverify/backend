import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  "Verified December 29, 2026. Suki AI, Inc. links its first-party Open Positions page from Careers. The page's declared client embeds the suki Greenhouse board. Opening and closing feeds reconciled seven published postings, including four India roles with native descriptions, posting dates, and employer application links. Lifecycle cleanup is disabled."

export const SUKI_CATALOG = {
  source: 'suki',
  companyName: 'Suki',
  officialBrandName: 'Suki AI, Inc.',
  adapter: 'script',
  companyCareerPage: 'https://www.suki.ai/careers/',
  officialCareersPageUrl: 'https://www.suki.ai/careers/',
  officialCareersHandoffUrl: 'https://www.suki.ai/open-positions/',
  greenhouseBoardToken: 'suki',
  greenhouseJobsApiUrl: 'https://boards-api.greenhouse.io/v1/boards/suki/jobs?content=true',
  companyDomain: 'suki.ai',
  atsPlatform: 'greenhouse',
  countryFilter: 'India',
  paginationStrategy: 'complete-greenhouse-board-feed-with-closing-roster-check',
  extractionStrategy:
    'official-careers-handoff+declared-greenhouse-client+native-board-with-india-location-evidence',
  zeroResultPolicy: 'evidence-required',
  lifecycleCleanupAllowed: false,
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'suki/jobs.json',
  modulePath: path.join(currentDir, 'script.js'),
}

export default SUKI_CATALOG
