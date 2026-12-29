import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026, the public Dream Sports client and site navigation declared https://www.dreamsports.group/lifeatdreamsports. The public site names Sporta Technologies Private Limited in Mumbai and lists Dream11 at https://www.dream11.com/ as a distinct brand. The Life at Dream Sports payload contains benefits, culture content and testimonials with no declared vacancy listing. Dream11 India and company-wide vacancy totals remain unknown.'

export const DREAM11_CATALOG = {
  source: 'dream11',
  companyName: 'Dream11',
  officialBrandName: 'Dream11',
  parentCompanyName: 'Dream Sports',
  adapter: 'script',
  homepageUrl: 'https://www.dream11.com/',
  companyCareerPage: 'https://www.dreamsports.group/lifeatdreamsports',
  parentCareersLandingUrl: 'https://www.dreamsports.group/lifeatdreamsports',
  historicalParentCareersUrl: 'https://www.dreamsports.group/careers',
  linkedCareersUrl: 'https://www.dreamsports.group/careers/',
  parentCareersClientUrl: 'https://www.dreamsports.group/static/js/main.5988c033.js',
  nativeCareersUrl: 'https://www.dreamsports.group/api/public/page/careers',
  publicSiteUrl: 'https://www.dreamsports.group/api/public/site',
  parentCompanyDomain: 'dreamsports.group',
  companyDomain: 'dream11.com',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'verified-dream-sports-client-and-public-careers-content',
  extractionStrategy: 'parent-publisher+declared-public-brand-and-careers-content+dream11-inventory-hold',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'dream11/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default DREAM11_CATALOG
