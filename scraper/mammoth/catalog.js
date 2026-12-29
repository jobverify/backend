import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const MAMMOTH_CATALOG = {
  source: 'mammoth',
  companyName: 'Mammoth',
  officialBrandName: 'Mammoth Analytics',
  adapter: 'script',
  companyCareerPage: 'https://mammoth.io/',
  companyDomain: 'mammoth.io',
  officialAboutUrl: 'https://mammoth.io/about/',
  historicalCareersUrl: 'https://mammoth.io/careers',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'verified-homepage-plus-current-careers-redirect',
  extractionStrategy: 'verified-first-party-homepage+declared-about-redirect+scoped-coverage-hold',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    "On December 29, 2026, Mammoth Analytics's verified homepage linked its canonical About page. The historical /careers URL returned HTTP 308 to /careers/, which returned HTTP 301 to /about/. Neither verified corporate document declared a public vacancy board. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.",
  modulePath: path.join(currentDir, 'script.js'),
}

export default MAMMOTH_CATALOG
