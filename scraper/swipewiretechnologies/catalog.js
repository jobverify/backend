import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SWIPEWIRE_TECHNOLOGIES_CATALOG = {
  source: 'swipewiretechnologies',
  companyName: 'Swipewire Technologies',
  officialBrandName: 'Swipe Wire',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  companyCareerPage: 'https://swipe-wire.com/career.html',
  contactEmail: 'info@swipe-wire.com',
  atsPlatform: 'first-party-careers-page-no-structured-openings',
  countryFilter: 'India',
  paginationStrategy: 'single-public-page',
  extractionStrategy: 'exact-first-party-portfolio-declaration-with-inventory-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'swipe-wire.com',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'Two matching December 29, 2026 HTTP 200 reads of the exact Swipe Wire careers page reconfirmed the general portfolio invitation for future projects at info@swipe-wire.com. There are no employer-declared role records on this page. Company-wide vacancy totals remain unknown and lifecycle cleanup is disabled.',
  dryRunFile: 'swipewiretechnologies/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default SWIPEWIRE_TECHNOLOGIES_CATALOG
