import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const BGD_TECH_PVT_LTD_CATALOG = {
  source: 'bgdtechpvtltd',
  companyName: 'BGD Tech PVT LTD',
  officialBrandName: 'BGD - Tech private limited',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  homepageUrl: 'https://bgd-limited.com/',
  companyCareerPage: 'https://bgd-limited.com/careers',
  atsPlatform: 'official-company-site-unresolved',
  countryFilter: 'India',
  paginationStrategy: 'single-page',
  extractionStrategy: 'verified-first-party-careers-unavailable',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'bgd-limited.com',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedSurfaceSummary:
    'The exact registered Careers URL returned HTTP 402 Payment Required. India and company-wide vacancy totals remain unknown and lifecycle cleanup is disabled.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default BGD_TECH_PVT_LTD_CATALOG
