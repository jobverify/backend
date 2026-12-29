import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const WISSEN_TECHNOLOGY_CATALOG = {
  source: 'wissentechnology',
  companyName: 'Wissen Technology',
  officialBrandName: 'Wissen',
  adapter: 'script',
  homepageUrl: 'https://www.wissen.com/',
  companyCareerPage: 'https://www.wissen.com/career/opportunities-wissen-technology',
  contactPageUrl: 'https://www.wissen.com/contact/writetous',
  companyDomain: 'wissen.com',
  atsPlatform: 'zohorecruit',
  handoffBoardUrl: 'https://careers.wissen.com/jobs/Careers',
  declaredBoardUrl: 'https://wissen.zohorecruit.in/jobs/Careers',
  orgId: '80238000000244522',
  pageId: '80238000000244670',
  countryFilter: 'India',
  paginationStrategy: 'paired-zoho-native-portal-and-public-inventory',
  extractionStrategy:
    'verified-employer-embed+zoho-public-listing+paired-full-native-role-details',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'The canonical www Wissen Technology careers page publishes the verified Zoho Careers embed. The declared Zoho site and employer-owned board both identify Wissen Technology Pvt. Ltd. and the same Careers page. On December 29 the registered board returned 56 India roles with matched full details and closing inventory. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'wissentechnology/jobs.json',
}

export default WISSEN_TECHNOLOGY_CATALOG
