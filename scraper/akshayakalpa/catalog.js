import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AKSHAYAKALPA_CATALOG = {
  source: 'akshayakalpa',
  companyName: 'Akshayakalpa',
  officialBrandName: 'Akshayakalpa Organic',
  adapter: 'script',
  companyCareerPage: 'https://akshayakalpa.org/',
  companyDomain: 'akshayakalpa.org',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'current-exact-corporate-publisher-review',
  extractionStrategy: 'matching-official-organization-subject-and-legal-brand',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-07-15',
  lastPublisherReviewOn: '2026-12-29',
  authoritativeCurrentPublication: true,
  verifiedOrganizationSubject: 'https://akshayakalpa.org/#organization',
  verifiedLegalOrganizationName: 'Akshayakalpa Farms and Foods Private Limited',
  verifiedInventoryStatus: 'coverage-gap',
  verifiedIndiaJobCount: null,
  verifiedPublicJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The current Akshayakalpa Organic and Akshayakalpa Organic Milk models refer to the same official organization subject, with the legal identity Akshayakalpa Farms and Foods Private Limited. The homepage and the 318 URLs listed in the corporate page sitemap declare no recruiting route. India and company vacancy totals remain unknown and lifecycle cleanup is disabled.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default AKSHAYAKALPA_CATALOG
