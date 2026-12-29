import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const CONFIGURED_REDIRECT_TARGET = 'http://www.infinitiofapex.com/'
export const VERIFIED_SURFACE_SUMMARY =
  'The configured Apex Imports homepage redirects to HANNA INFINITI of Apex in North Carolina. The linked Careers page identifies the dealership. Apex Imports vacancy totals remain unknown and lifecycle cleanup is disabled.'

export const APEX_IMPORTS_CATALOG = {
  source: 'apeximports',
  companyName: 'Apex Imports',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  modulePath: path.join(currentDir, 'script.js'),
  companyCareerPage: 'https://www.apeximports.com/',
  homepageUrl: 'https://www.apeximports.com/',
  robotsTxtUrl: 'https://www.apeximports.com/robots.txt',
  sitemapUrl: 'https://www.apeximports.com/sitemap.xml',
  careersRouteUrls: [
    'https://www.apeximports.com/careers',
    'https://www.apeximports.com/career',
    'https://www.apeximports.com/jobs',
    'https://www.apeximports.com/join-us',
    'https://www.apeximports.com/work-with-us',
    'https://www.apeximports.com/openings',
  ],
  companyDomain: 'apeximports.com',
  atsPlatform: 'official-company-site-unresolved',
  countryFilter: 'India',
  paginationStrategy: 'registered-employer-redirect',
  extractionStrategy: 'verified-registered-redirect-coverage-gap',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default APEX_IMPORTS_CATALOG
