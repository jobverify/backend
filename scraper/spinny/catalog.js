import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SPINNY_CATALOG = {
  source: 'spinny',
  companyName: 'Spinny',
  officialBrandName: 'Spinny',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  companyCareerPage: 'https://www.spinny.com/careers/',
  companyDomain: 'spinny.com',
  atsPlatform: 'darwinbox',
  countryFilter: 'India',
  paginationStrategy: 'spinny-unfiltered-jobs-and-closing-reconciliation',
  extractionStrategy: 'spinny-first-party-list-and-detail-with-declared-darwinbox-application-links',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  officialCareersHandoffUrl: 'https://spinzone.darwinbox.in/ms/candidatev2/main/careers',
  historicalCareersHandoffUrl: 'https://spinzone.darwinbox.in/ms/candidate/careers',
  darwinboxOrigin: 'https://spinzone.darwinbox.in',
  darwinboxCompanyId: 'main',
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'The current first-party Spinny careers client declares its public jobs and role details feeds and a role-specific Darwinbox application link. The December 28 opening and closing listings matched 12 India role details. The sampled Darwinbox destination presented an access challenge.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default SPINNY_CATALOG
