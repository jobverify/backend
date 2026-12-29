import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Verified on December 29, 2026 that https://hasura.io/careers/ redirects to https://promptql.io/careers and its active hiring links declare https://jobs.gem.com/promptql. The board declares the reviewed Gem client and its public GraphQL read contract. Matching opening and closing rosters show five postings, including one India talent-community entry and Forward Deployed Analyst, Bangalore. Native detail confirms both India locations and a December 2025 posting date. Company-wide vacancy coverage remains unknown.'

export const HASURA_CATALOG = {
  source: 'hasura',
  companyName: 'Hasura',
  officialBrandName: 'PromptQL',
  adapter: 'script',
  dryRunFile: 'hasura/jobs.json',
  companyCareerPage: 'https://hasura.io/careers/',
  redirectedCareersPageUrl: 'https://promptql.io/careers',
  officialGemBoardUrl: 'https://jobs.gem.com/promptql',
  graphqlApiUrl: 'https://jobs.gem.com/api/public/graphql',
  gemBoardBundleUrl: 'https://static.gem.com/scripts/jobBoards.BHnFi66E.v2.min.js',
  gemBoardTrackingId: '4a76acaa-70ac-4e16-bedb-d4426e6a9d3c',
  verifiedPublicPostingCount: 5,
  verifiedIndiaScopedPostingCount: 2,
  verifiedIndiaActionableRoleCount: 1,
  verifiedSampleJobUrl: 'https://jobs.gem.com/promptql/am9icG9zdDqFcCqALL3yOrMp6tFzI6t8',
  verifiedSampleApplyUrl:
    'https://jobs.gem.com/promptql/am9icG9zdDqFcCqALL3yOrMp6tFzI6t8/application',
  atsPlatform: 'gem',
  countryFilter: 'India',
  paginationStrategy: 'single-public-graphql-job-board-query',
  extractionStrategy:
    'verified-hasura-careers-redirect+verified-gem-board-shell+public-graphql-list-query+public-graphql-detail-query+india-location-filter+talent-community-exclusion',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'jobs.gem.com',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default HASURA_CATALOG
