import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERTEX_GLOBAL_SERVICES_CATALOG = {
  source: 'vertexglobalservices',
  companyName: 'Vertex Global Services',
  officialBrandName: 'Vertex Global Services',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  homepageUrl: 'https://vertexglobalservices.com/',
  companyCareerPage: 'https://vertexglobalservices.com/about/careers/',
  companyDomain: 'vertexglobalservices.com',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'first-party-careers-intake',
  extractionStrategy:
    'verified-careers-publisher+responsive-template-exclusion+generic-cv-intake',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  companyIndiaTotal: null,
  companyGlobalTotal: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The current Vertex Global Services homepage declares the Team Unstoppables careers page. The public page offers generic CV intake. Its declared stylesheet suppresses the Finovate placeholders and consultation link at desktop, tablet and mobile widths. Company vacancy totals remain unknown and cleanup is disabled.',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'vertexglobalservices/jobs.json',
}

export default VERTEX_GLOBAL_SERVICES_CATALOG
