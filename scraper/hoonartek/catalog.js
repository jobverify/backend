import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  "Hoonartek's official https://hoonartek.com/company/career/ declares https://hoonartek.sensehq.com/careers/api/postings. Its public SenseHQ board at https://hoonartek.sensehq.com/careers and the role pages disclose server-rendered role and office information. The configured board contained 24 postings on December 29, 2026, and 21 roles had compatible India worksite evidence. Two verified India roles had blank descriptions, two Remote roles lacked a country, and one posting listed a US worksite alongside an India office. Company-wide vacancy totals are unknown."

export const HOONARTEK_CATALOG = {
  source: 'hoonartek',
  companyName: 'Hoonartek',
  officialBrandName: 'Hoonartek',
  adapter: 'script',
  dryRunFile: 'hoonartek/jobs.json',
  companyCareerPage: 'https://hoonartek.com/company/career/',
  officialJobsApiUrl: 'https://hoonartek.sensehq.com/careers/api/postings',
  publicJobBoardUrl: 'https://hoonartek.sensehq.com/careers',
  publicJobDetailBaseUrl: 'https://hoonartek.sensehq.com/careers/jobs/',
  publicJobDetailApiBaseUrl: 'https://hoonartek.sensehq.com/careers/api/postings/',
  atsPlatform: 'sensehq',
  countryFilter: 'India',
  paginationStrategy: 'sensehq-public-board-pagination-with-closing-roster',
  extractionStrategy: 'official-careers-delegation+public-sensehq-board-and-role-data+native-india-worksite',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'hoonartek.com',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedPublicPostingCount: 24,
  verifiedIndiaRoleCount: 21,
  verifiedSampleJobUrl: 'https://hoonartek.sensehq.com/careers/jobs/55510',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default HOONARTEK_CATALOG
