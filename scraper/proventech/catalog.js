import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVENTECH_CATALOG = {
  source: 'proventech',
  companyName: 'Proventech',
  officialBrandName: 'ProvenTech',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  homepageUrl: 'https://proventech.in/',
  companyCareerPage: 'https://proventech.in/index?temp=career',
  legacyPublicCareersUrl: 'https://new.proventech.in/index?temp=career',
  sharedResumeDeclarationUrl: 'https://proventech.in/index?temp=career',
  atsPlatform: 'official-first-party-role-cards',
  countryFilter: 'India',
  paginationStrategy: 'matched-first-party-inline-role-reads',
  extractionStrategy: 'verified-corporate-career-link+inline-role-observations+shared-resume-declaration',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'proventech.in',
  verifiedOn: '2026-12-29',
  sourceScopeComplete: false,
  companyIndiaTotal: null,
  companyGlobalTotal: null,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The current ProvenTech homepage declares the public Careers route on proventech.in. Two current reads match four Hyderabad role cards and the shared resume intake declaration. Full role criteria and company vacancy totals remain unverified, and lifecycle cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default PROVENTECH_CATALOG
