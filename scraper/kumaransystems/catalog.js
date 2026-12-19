import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const KUMARAN_SYSTEMS_CATALOG = {
  source: 'kumaransystems',
  companyName: 'Kumaran Systems',
  officialBrandName: 'Kumaran Systems Pvt Ltd',
  adapter: 'script',
  homepageUrl: 'https://kumaran.com/',
  companyCareerPage: 'https://kumaran.com/careers/',
  jobsApiUrl: 'https://careers.kumaran.com/recruit/v2/public/Job_Openings?pagename=Careers&source=CareerSite',
  atsPlatform: 'first-party-careers-page-with-public-zoho-recruit-api',
  countryFilter: 'India',
  paginationStrategy: 'complete-native-portal-api-array+declared-rss+closing-membership',
  extractionStrategy: 'current-astro-publisher+zoho-native-full-details+rss-reconciliation+explicit-india-country',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'kumaran.com',
  verifiedOn: '2026-12-06',
  verifiedJobCount: 49,
  verifiedSurfaceSummary:
    'Verified on December 6, 2026: the current Astro careers component declares the careers.kumaran.com Zoho board and complete public API. Its 69 native rows contain 68 published roles, reconciled with the declared RSS feed, including 49 published India openings with explicit native country and full closing details. Final native membership follows detail and publisher closing checks. Completeness covers this configured public inventory; company-wide totals remain unknown.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default KUMARAN_SYSTEMS_CATALOG
