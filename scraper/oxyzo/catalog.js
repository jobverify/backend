import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const OXYZO_CATALOG = {
  source: 'oxyzo',
  companyName: 'Oxyzo',
  officialBrandName: 'Oxyzo Financial Services Ltd',
  adapter: 'script',
  homepageUrl: 'https://www.oxyzo.in/',
  companyCareerPage: 'https://www.oxyzo.in/',
  officialCareersPageUrl: null,
  historicalCareersPageUrl: 'https://www.oxyzocareers.in/',
  jobPagePrefix: 'https://www.oxyzocareers.in/jobs/',
  paginationQueryParam: 'comp-lyh6vd88_page',
  companyDomain: 'oxyzo.in',
  atsPlatform: 'official-current-corporate-careers-declaration-unavailable',
  countryFilter: 'India',
  paginationStrategy: 'first-party-homepage-and-declared-about-with-closing-homepage',
  extractionStrategy: 'matched-corporate-publisher+literal-about-page+declared-hiring-scope-unresolved',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026, Oxyzo corporate https://www.oxyzo.in/ and its declared https://www.oxyzo.in/about/company page identified the employer without a current recruiting destination. The historical https://www.oxyzocareers.in/ microsite is available to the reader only if the corporate publisher redeclares it. Company and India totals remain unknown, and lifecycle cleanup is disabled.',
  dryRunFile: 'oxyzo/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default OXYZO_CATALOG
