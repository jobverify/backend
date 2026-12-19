import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SYMPHONY_CATALOG = {
  source: 'symphony',
  companyName: 'Symphony',
  officialBrandName: 'Symphony Limited',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'symphony/jobs.json',
  companyCareerPage: 'https://symphonylimited.com/careers/current-openings/',
  officialCareersPageUrl: 'https://symphonylimited.com/careers/current-openings/',
  officialCareersLandingUrl: 'https://symphonylimited.com/careers/',
  companyDomain: 'symphonylimited.com',
  atsPlatform: 'official-careers-page-no-current-openings',
  countryFilter: 'India',
  paginationStrategy: 'current-openings-page-and-declared-Hindi-alternate+closing-pages',
  extractionStrategy: 'active-complete-public-empty-content+reviewed-declared-controllers+matching-closing-pages',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'Current English and declared Hindi public openings pages explicitly state there are no vacancies. Their complete active main content has no role cards, vacancy filters or loader. The runtime reviews each declared custom controller version, rejects new recruitment handoffs or contradictory roles, and verifies matching closing pages before reporting complete empty public inventory.',
}

export default SYMPHONY_CATALOG
