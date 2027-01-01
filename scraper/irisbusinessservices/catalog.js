import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const IRIS_BUSINESS_SERVICES_CATALOG = {
  source: 'irisbusinessservices',
  companyName: 'IRIS Business Services',
  officialBrandName: 'IRIS RegTech Solutions Limited (formerly known as IRIS Business Services Limited)',
  adapter: 'script',
  homepageUrl: 'https://irisbusiness.com/',
  companyCareerPage: 'https://irisregtech.com/about-us/careers/current-openings/',
  companyDomain: 'irisregtech.com',
  kekaBoardUrl: 'https://irsl.keka.com/careers/',
  kekaIdentifier: '01edd099-97eb-4b24-a38b-4f0d22b0e27f',
  atsPlatform: 'keka',
  countryFilter: 'India',
  paginationStrategy: 'unfiltered-keka-active-feed-with-closing-roster-check',
  extractionStrategy: 'official-keka-widget+tenant-identity+typed-or-corroborated-native-worksite',
  zeroResultPolicy: 'evidence-required',
  lifecycleCleanupAllowed: false,
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    "The registered scraper verifies the official IRIS Keka widget, tenant and unfiltered active roster. Opening and closing reads reconciled 46 India roles. Two postings supplied their worksite in the role description, and their exact locations matched the same board's typed India offices. Lifecycle cleanup is disabled.",
  dryRunFile: 'irisbusinessservices/jobs.json',
  modulePath: path.join(currentDir, 'script.js'),
}

export default IRIS_BUSINESS_SERVICES_CATALOG
