import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const BRIDGEI2I_ANALYTICS_SOLUTIONS_CATALOG = {
  source: 'bridgei2ianalyticssolutions',
  companyName: 'Bridgei2i Analytics Solutions',
  officialBrandName: 'BRIDGEi2i',
  adapter: 'script',
  homepageUrl: 'https://bridgei2i.com/',
  companyCareerPage: 'https://bridgei2i.com/',
  acquisitionNoticeUrl: 'https://newsroom.accenture.com/news/2021/accenture-completes-acquisition-of-bridgei2i',
  linkedParentCareersPage: 'https://www.accenture.com/us-en/careers/explore-careers/area-of-interest/ai-data-science-careers?aoi=Artificial%20Intelligence%20(AI)%20%26%20Data%20Science',
  companyDomain: 'bridgei2i.com',
  atsPlatform: 'official-accenture-data-careers-handoff',
  countryFilter: 'India',
  paginationStrategy: 'exact-bridgei2i-to-accenture-and-declared-data-careers',
  extractionStrategy: 'current-accenture-data-careers-bridgei2i-employer-scope-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  authoritativeCurrentPublication: true,
  verifiedSurfaceSummary:
    'The exact BRIDGEi2i domain handoff reaches Accenture AI and Data and its declared Data Careers page. Accenture’s official acquisition notice confirms the relationship. Current BRIDGEi2i vacancy authority and totals remain unknown.',
  dryRunFile: 'bridgei2ianalyticssolutions/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default BRIDGEI2I_ANALYTICS_SOLUTIONS_CATALOG
