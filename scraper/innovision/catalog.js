import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const INNOVISION_CATALOG = {
  source: 'innovision',
  companyName: 'Innovision',
  officialBrandName: 'Innovision Limited',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  companyCareerPage: 'https://www.innovision.co.in/careers/',
  homepageUrl: 'https://www.innovision.co.in/',
  applicationUrl: 'mailto:careers@innovision.co.in',
  companyDomain: 'innovision.co.in',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'matched-first-party-inline-openings-reads',
  extractionStrategy: 'verified-first-party-careers-page+inline-opening-observations+declared-shared-resume-email',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  dryRunFile: 'innovision/jobs.json',
  verifiedOn: '2026-12-29',
  sourceScopeComplete: false,
  companyIndiaTotal: null,
  companyGlobalTotal: null,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'Two current reads of the Innovision Careers page confirm five inline opening cards and a shared resume email declaration. Individual role criteria, application control behavior, and company vacancy totals remain unverified, and lifecycle cleanup is disabled.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default INNOVISION_CATALOG
