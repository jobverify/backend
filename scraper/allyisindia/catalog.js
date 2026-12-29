import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const ALLYIS_INDIA_CATALOG = {
  source: 'allyisindia',
  companyName: 'Allyis India',
  officialBrandName: 'Tech Mahindra Allyis',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  homepageUrl: 'https://www.allyis.com/ind/careers',
  companyCareerPage: 'https://www.allyis.com/ind/careers',
  embeddedJobsUrl: 'https://staffing.allyisapps.com/home/listjobs/114025',
  atsPlatform: 'official-careers-page-plus-declared-embedded-jobs-handoff',
  countryFilter: 'India',
  paginationStrategy: 'single-first-party-careers-page-plus-declared-iframe-validation',
  extractionStrategy: 'verified-first-party-careers-page-and-declared-iframe-transport-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'allyis.com',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026 https://www.allyis.com/ind/careers returned HTTP 200 with Jobs at Allyis, India and exactly one declaration of the India jobs iframe https://staffing.allyisapps.com/home/listjobs/114025. The declared iframe encountered UND_ERR_CONNECT_TIMEOUT before HTTP. Exact transport evidence is retained, vacancy totals remain unknown and lifecycle cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default ALLYIS_INDIA_CATALOG
