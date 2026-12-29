import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Verified on December 29, 2026 that https://www.elcompanies.com/en/careers is The Estee Lauder Companies careers publisher and declares the configured career category pages. The India and Chennai widget values describe the page location setting. The reviewed legacy jobs host did not resolve, and the current pages provide no independently verified India vacancy feed or company-wide total.'

export const ESTEE_LAUDER_INDIA_CATALOG = {
  source: 'esteelauderindia',
  companyName: 'Estee Lauder India',
  officialBrandName: 'The Estee Lauder Companies',
  adapter: 'script',
  companyCareerPage: 'https://www.elcompanies.com/en/careers',
  brandJobsPage: 'https://www.elcompanies.com/en/careers/brand-jobs',
  corporateJobsPage: 'https://www.elcompanies.com/en/careers/corporate-jobs',
  retailJobsPage: 'https://www.elcompanies.com/en/careers/retail-jobs',
  technologyJobsPage: 'https://www.elcompanies.com/en/careers/technology-jobs',
  searchJobsPage: 'https://www.elcompanies.com/en/careers/search-jobs',
  companyDomain: 'elcompanies.com',
  atsPlatform: 'official-company-careers-publisher',
  countryFilter: 'India',
  paginationStrategy: 'verified-company-careers-hub-and-declared-category-pages',
  extractionStrategy:
    'verified-publisher-and-widget-location-observation-with-india-coverage-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'esteelauderindia/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default ESTEE_LAUDER_INDIA_CATALOG
