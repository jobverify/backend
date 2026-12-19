export const VERIFIED_SURFACE_SUMMARY =
  'The current Outdoors91 terms identify Alphavector (India) Pvt. Ltd as website owner/operator and the corporate navigation declares /career. The current pinned stylesheet and accordion controller distinguish three published full roles from one CSS-hidden role. Two Ahmedabad roles have inferred India country from their explicit office statements and the current employer Gujarat postal address; the Mumbai role remains held without equivalent country corroboration. Native posting and closing dates are absent. The source retains incomplete India scope and forbids lifecycle cleanup.'

export const ALPHAVECTOR_CATALOG = {
  source: 'alphavector',
  companyName: 'Alphavector',
  adapter: 'script',
  modulePath: '../../scraper/alphavector/script.js',
  companyCareerPage: 'https://www.outdoors91.com/career',
  companyDomain: 'outdoors91.com',
  employerOwnershipUrl: 'https://www.outdoors91.com/terms',
  atsPlatform: 'official-company-careers',
  authoritativeCurrentPublication: true,
  countryFilter: 'India',
  paginationStrategy: 'current-unpaginated-public-accordion-and-closing-inventory-reconciliation',
  extractionStrategy:
    'current-employer-ownership+declared-careers+full-role-criteria+pinned-controller-and-CSS-visibility+office-country-provenance+explicit-qualification-holds',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedPublicJobCount: 3,
  verifiedIndiaJobCount: null,
  verifiedQualifiedIndiaJobCount: 2,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default ALPHAVECTOR_CATALOG

