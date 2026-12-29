import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AMNET_SYSTEMS_CATALOG = {
  source: 'amnetsystems',
  companyName: 'Amnet Systems',
  officialBrandName: 'Amnet',
  adapter: 'script',
  homepageUrl: 'https://amnet.com/',
  companyCareerPage: 'https://amnet.com/life-at-amnet',
  historicalCareersUrl: 'https://amnet.com/life-at-amnet/',
  atsPlatform: 'official-company-careers-email-only',
  countryFilter: 'India',
  paginationStrategy: 'verified-homepage-plus-canonical-careers',
  extractionStrategy: 'verified-canonical-careers+generic-resume-intake+scoped-vacancy-hold',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  normalizationProfile: 'engineering-default',
  companyDomain: 'amnet.com',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026, the historical slash-terminated careers URL returned HTTP 301 to https://amnet.com/life-at-amnet, which is the careers URL declared by the Amnet homepage. The current careers page provides general résumé intake through a protected email control and publishes no role cards or ATS delegation. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default AMNET_SYSTEMS_CATALOG
