import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Verified on 2026-12-06 that https://coralogix.com/careers/ declares the exact Comeet 06.004 public tenant and its complete native array of 58 roles. Twelve explicitly typed India postings retain full same-ID Description and Requirements, employer/title/workplace identity, closing details and final inventory membership. The current first-party role under https://coralogix.com/careers/co/ also matches the native Remote, India criteria and country. The configured public inventory is complete; company-wide totals remain null. Posting dates stay unknown, and application execution is not part of the acquisition contract.'

export const CORALOGIX_CATALOG = {
  source: 'coralogix',
  companyName: 'Coralogix',
  officialBrandName: 'Coralogix',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'coralogix/jobs.json',
  companyCareerPage: 'https://coralogix.com/careers/',
  companyDomain: 'coralogix.com',
  atsPlatform: 'comeet',
  countryFilter: 'India',
  paginationStrategy: 'first-party-declared-exact-comeet-complete-array+final-inventory-after-closing-details',
  extractionStrategy:
    'current-corporate-client+exact-native-tenant+explicit-countries+full-original-visible-criteria+closing',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedPublicJobCount: 12,
  verifiedSampleJobUrl:
    'https://www.comeet.com/jobs/coralogix/06.004/automation-engineer/4A.570',
  verifiedSampleSecondaryJobUrl:
    'https://www.comeet.com/jobs/coralogix/06.004/cloud-and-observability-engineer-remote-role-6pm---3am/4D.169',
  verifiedSampleTertiaryJobUrl:
    'https://www.comeet.com/jobs/coralogix/06.004/cloud-security-analyst/92.E3F',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default CORALOGIX_CATALOG
