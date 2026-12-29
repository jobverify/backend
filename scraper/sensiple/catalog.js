import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SENSIPLE_CATALOG = {
  source: 'sensiple',
  companyName: 'Sensiple',
  officialBrandName: 'Sensiple',
  adapter: 'script',
  companyCareerPage: 'https://www.sensiple.com/careers/',
  jobsApiUrl: 'https://www.sensiple.com/wp-admin/admin-ajax.php?action=sensiple_careers_jobs',
  companyDomain: 'sensiple.com',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'single-first-party-admin-ajax-payload',
  extractionStrategy: 'verified-careers-page+same-domain-admin-ajax-jobs-payload',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'The current Sensiple careers page declares a same-origin anonymous job-list GET. The verified response contained seven published role descriptions with Chennai worksite evidence in the role fields or original criteria. Company-wide and India vacancy totals remain unknown.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'sensiple/jobs.json',
}

export default SENSIPLE_CATALOG
