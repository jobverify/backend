import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const ISKILLBOX_CATALOG = {
  source: 'iskillbox',
  companyName: 'iSkillBox',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  companyCareerPage: 'https://iskillbox.com/career/',
  officialHomepageUrl: 'https://iskillbox.com/',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'verified-publisher-shells-and-declared-public-client',
  extractionStrategy:
    'verified-corporate-training-app-employer-coverage-gap',
  authoritativeCurrentPublication: true,
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'iskillbox.com',
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'Verified on December 28, 2026 that https://iskillbox.com/ and https://iskillbox.com/career/ load the same first-party training and enterprise enquiry application. The current public client repeats the verified iSkillBox corporate contact details. Company and India vacancy totals are unknown.',
  dryRunFile: 'iskillbox/jobs.json',
}

export default ISKILLBOX_CATALOG
