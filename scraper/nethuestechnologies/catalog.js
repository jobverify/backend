import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const NETHUES_TECHNOLOGIES_CATALOG = {
  source: 'nethuestechnologies',
  companyName: 'Nethues Technologies',
  officialBrandName: 'Nethues Technologies',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  companyCareerPage: 'https://www.nethues.com/careers/',
  sharedApplicationDeclarationUrl: 'https://www.nethues.com/careers/#applyNow',
  companyDomain: 'nethues.com',
  atsPlatform: 'official-company-careers-page',
  countryFilter: 'India',
  paginationStrategy: 'matched-first-party-inline-role-reads',
  extractionStrategy: 'verified-careers-publisher+exact-inline-detail-bindings+original-publication-dates+shared-intake-declaration',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  sourceScopeComplete: false,
  companyIndiaTotal: null,
  companyGlobalTotal: null,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'Two current reads of the Nethues employer Careers page identify the Full Stack Developer and four other Rohini role cards. The public tab controller binds their inline details, and the original posting dates are in June or September 2024. Company vacancy totals and application activation remain unverified, and lifecycle cleanup is disabled.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default NETHUES_TECHNOLOGIES_CATALOG
