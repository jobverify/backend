import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const ONIDA_CATALOG = {
  source: 'onida',
  companyName: 'Onida',
  officialBrandName: 'Onida',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  companyCareerPage: 'https://onida.com/life-at-onida/',
  officialHomepageUrl: 'https://onida.com/',
  companyDomain: 'onida.com',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'verified-life-page-only',
  extractionStrategy: 'verified-homepage-handoff+verified-life-page-placeholder-invitation',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  blockedCareersRouteUrls: [
    'https://onida.com/current-openings/',
    'https://onida.com/careers/',
  ],
  currentOpeningsPlaceholderHref: 'javascript:;',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'The current Onida homepage declares https://onida.com/life-at-onida/. The Life page shows a Current Openings invitation with a page-local placeholder target. Company-wide and India vacancy totals remain unknown.',
  dryRunFile: 'onida/jobs.json',
}

export default ONIDA_CATALOG
