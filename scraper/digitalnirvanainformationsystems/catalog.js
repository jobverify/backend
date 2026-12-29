import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const DIGITAL_NIRVANA_INFORMATION_SYSTEMS_CATALOG = {
  source: 'digitalnirvanainformationsystems',
  companyName: 'Digital Nirvana Information Systems',
  officialBrandName: 'Digital Nirvana',
  adapter: 'script',
  homepageUrl: 'https://digital-nirvana.com/',
  companyCareerPage: 'https://digital-nirvana.com/careers-at-digital-nirvana/',
  atsPlatform: 'official-company-careers-page-mailto-apply',
  countryFilter: 'India',
  paginationStrategy: 'single-first-party-careers-page-with-location-tabs-and-deduped-mailto-roles',
  extractionStrategy: 'verified-homepage-careers-link+verified-careers-page+india-tab-role-block-extraction',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'digital-nirvana.com',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'The redesigned homepage at https://digital-nirvana.com/ declares the first-party careers page at https://digital-nirvana.com/careers-at-digital-nirvana/. The careers page lists California, USA, Hyderabad, India, and Coimbatore, India tabs. Three India cards with employer email applications resolve to two unique India openings, Editor/Senior Editor - Financial Content and Editor & Captioner. Employer-wide vacancy totals remain unknown.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'digitalnirvanainformationsystems/jobs.json',
}

export default DIGITAL_NIRVANA_INFORMATION_SYSTEMS_CATALOG
