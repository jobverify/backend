import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const MOBILEUM_CATALOG = {
  source: 'mobileum',
  companyName: 'Mobileum',
  officialBrandName: 'Mobileum',
  adapter: 'script',
  homepageUrl: 'https://www.mobileum.com/',
  companyCareerPage: 'https://www.mobileum.com/about/careers-and-culture',
  recruitPageUrl: 'https://mobileum-node.my.salesforce-sites.com/Recruit/',
  companyDomain: 'mobileum.com',
  atsPlatform: 'salesforce-applicant-portal',
  countryFilter: 'India',
  paginationStrategy: 'single-first-party-careers-page-plus-salesforce-vacancies-table',
  extractionStrategy:
    'current-first-party-iframe+active-salesforce-table+native-details+closing-inventory-reconciliation',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedPublicJobCount: 3,
  verifiedSurfaceSummary:
    'On December 6, 2026 the active Job Opportunities iframe on Mobileum careers declares the public Salesforce Current Vacancies table. Page 1 of 1 contains three Bengaluru, India vacancies: VN5872, VN5469 and VN5875. Each current detail has matching native identity, explicit country and full authored criteria. A closing table read reconciles the same three vacancies; incomplete pagination, unknown countries and detail failures cannot authorize verified zero or cleanup.',
  dryRunFile: 'mobileum/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default MOBILEUM_CATALOG
