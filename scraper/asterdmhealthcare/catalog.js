export const VERIFIED_SURFACE_SUMMARY =
  'The current exact employer website identifies Aster DM Quality Care Ltd. as formerly Aster DM Healthcare Ltd. Its Careers page declares general resume intake across Aster, CARE, Evercare and KIMSHEALTH Bangladesh. Company and India vacancy totals remain unknown and lifecycle cleanup is disabled.'

const HISTORICAL_VERIFIED_SURFACE_SUMMARY =
  'Verified on October 3, 2026 that the former Aster DM Healthcare India website redirects to https://www.asterqualitycare.com/, which identifies Aster DM Quality Care Ltd. as formerly Aster DM Healthcare Ltd. The official Careers navigation leads to https://www.asterqualitycare.com/careers, a general resume intake form with no public job listings or Oracle handoff. The former Oracle Candidate Experience board at https://hcdt.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX still responds, but its India finder remains at 2430 roles with its last visible postings in June 2026; this source does not collect those legacy listings.'

export const ASTER_DM_HEALTHCARE_CATALOG = {
  source: 'asterdmhealthcare',
  companyName: 'Aster DM Healthcare',
  adapter: 'script',
  modulePath: '../../scraper/asterdmhealthcare/script.js',
  companyCareerPage: 'https://www.asterqualitycare.com/careers',
  homepageUrl: 'https://www.asterqualitycare.com/',
  companyDomain: 'asterqualitycare.com',
  legacyHomepageUrl: 'https://www.asterdmhealthcare.in/',
  legacyCareersUrl: 'https://www.asterdmhealthcare.in/careers',
  oracleCandidateExperienceUrl: 'https://hcdt.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX',
  workspaceDomain: 'hcdt.fa.us2.oraclecloud.com',
  listingApiBaseUrl: 'https://hcdt.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions',
  detailApiBaseUrl: 'https://hcdt.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails',
  publicJobsBaseUrl: 'https://hcdt.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX/job/',
  siteNumber: 'CX',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'matched-official-homepage-and-group-careers-intake',
  extractionStrategy: 'bounded-legal-publisher-and-group-resume-declaration',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-10-03',
  lastPublisherReviewOn: '2026-12-29',
  authoritativeCurrentPublication: true,
  verifiedLegalOrganizationName: 'Aster DM Quality Care Ltd.',
  groupIntakeBrands: ['Aster','CARE','Evercare','KIMSHEALTH Bangladesh'],
  verifiedInventoryStatus: 'coverage-gap',
  verifiedIndiaJobCount: null,
  verifiedPublicJobCount: null,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  historicalVerifiedSurfaceSummary: HISTORICAL_VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'asterdmhealthcare/jobs.json',
}

export default ASTER_DM_HEALTHCARE_CATALOG

