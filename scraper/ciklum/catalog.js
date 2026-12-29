import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const CIKLUM_CATALOG = {
  source: 'ciklum',
  companyName: 'Ciklum',
  officialBrandName: 'Ciklum',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  officialCareersLandingUrl: 'https://jobs.ciklum.com/offices/india/',
  companyCareerPage:
    'https://explore-jobs.ciklum.com/en/sites/ciklum-career/jobs?lastSelectedFacet=LOCATIONS&selectedLocationsFacet=300000000468243',
  oracleCandidateExperienceUrl:
    'https://explore-jobs.ciklum.com/en/sites/ciklum-career/jobs?lastSelectedFacet=LOCATIONS&selectedLocationsFacet=300000000468243',
  workspaceDomain: 'ialmme.fa.ocs.oraclecloud.com',
  listingApiBaseUrl:
    'https://ialmme.fa.ocs.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions',
  detailApiBaseUrl:
    'https://ialmme.fa.ocs.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails',
  publicJobsBaseUrl: 'https://explore-jobs.ciklum.com/en/sites/ciklum-career/job/',
  siteNumber: 'CX_1001',
  selectedLocationsFacet: '300000000468243',
  atsPlatform: 'oracle-cloud',
  countryFilter: 'India',
  paginationStrategy: 'oracle-location-facet-offset-pagination',
  extractionStrategy:
    'verified-first-party-india-page+verified-first-party-oracle-shell+oracle-location-facet-listing-api+oracle-detail-api',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'jobs.ciklum.com',
  verifiedOn: '2026-12-29',
  verifiedJobCount: null,
  sourceScopeComplete: false,
  companyIndiaTotal: null,
  companyGlobalTotal: null,
  lifecycleCleanupAllowed: false,
  sampleJobUrl: 'https://explore-jobs.ciklum.com/en/sites/ciklum-career/job/5452',
  verifiedSurfaceSummary:
    'The official India careers publisher at https://jobs.ciklum.com/offices/india/ still declares Oracle site CX_1001 and selectedLocationsFacet=300000000468243. The registered open and close reads agreed on 20 roles in that configured India facet. Company-wide scope and application state remain unverified, and cleanup is disabled.',
  dryRunFile: 'ciklum/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default CIKLUM_CATALOG
