import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AIRTEL_DIGITAL_CATALOG = {
  source: 'airteldigital',
  companyName: 'Airtel Digital',
  officialBrandName: 'Airtel',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  companyCareerPage: 'https://careers.airtel.com/',
  companyDomain: 'careers.airtel.com',
  sharedDarwinboxUrl: 'https://airtel.darwinbox.in/ms/candidatev2/main/careers/allJobs',
  sharedCareersApiUrl: 'https://careersapi.airtel.com/',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'verified-parent-careers-and-reviewed-client',
  extractionStrategy: 'exact-airtel-careers-and-client-with-digital-scope-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026 the exact https://careers.airtel.com/ shell recovered and the same-origin https://careers.airtel.com/static/js/main.57023176.js client matched its reviewed hash. The client declares the shared Airtel Darwinbox board and https://careersapi.airtel.com/. Airtel Digital-specific role authority and vacancy totals remain unknown, and lifecycle cleanup is disabled.',
  dryRunFile: 'airteldigital/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default AIRTEL_DIGITAL_CATALOG
