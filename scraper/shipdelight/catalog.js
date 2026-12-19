import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SHIPDELIGHT_CATALOG = {
  source: 'shipdelight',
  companyName: 'Shipdelight',
  officialBrandName: 'Shipdelight Logistics Technologies Pvt Ltd.',
  adapter: 'script',
  companyCareerPage: 'https://shipdelight.com/career',
  officialCareersPageUrl: 'https://shipdelight.com/career',
  companyDomain: 'shipdelight.com',
  atsPlatform: 'first-party-empty-careers-page',
  countryFilter: 'India',
  paginationStrategy: 'single-public-page',
  extractionStrategy: 'active-complete-openings-content+reviewed-unconditional-renderer+closing-page',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'The current public Current Job Openings section explicitly says No open position available. Its declared Next.js careers component renders that assertion unconditionally, without a vacancy loader, filter or pagination. The runtime validates active employer/content identity, the reviewed current renderer, absence of contradictory roles or additional handoffs, and a matching closing page before reporting verified empty inventory.',
  dryRunFile: 'shipdelight/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default SHIPDELIGHT_CATALOG
