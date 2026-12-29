import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const LAVENDER_TECHNOLOGY_CATALOG = {
  source: 'lavendertechnology',
  companyName: 'Lavender Technology',
  officialBrandName: 'Lavender Technologies',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  homepageUrl: 'https://lavendertechnologies.com/',
  companyCareerPage: 'https://lavendertechnologies.com/',
  companyDomain: 'lavendertechnologies.com',
  officialContactLocation: 'Alappuzha, Kerala, India',
  declaredOpenGraphSiteUrl: 'https://lavendertechnologies.in/',
  atsPlatform: 'official-company-site-contact-only',
  countryFilter: 'India',
  paginationStrategy: 'homepage-and-declared-contact-client',
  extractionStrategy:
    'verified-exact-name-publisher+reviewed-contact-client+unverified-recruiting-scope',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  sourceScopeComplete: false,
  companyIndiaTotal: null,
  companyGlobalTotal: null,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The registered Lavender Technologies .com publisher returns its branded contact shell. Its declared public Contact client identifies the company location in Alappuzha, Kerala, India. The separately declared .in Open Graph site could not be resolved during verification. Vacancy totals remain unknown and cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'lavendertechnology/jobs.json',
}

export default LAVENDER_TECHNOLOGY_CATALOG
