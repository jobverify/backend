export const LEGACY_HEADOUT_CATALOG = {
  source: 'headout',
  companyName: 'Headout',
  officialBrandName: 'Headout',
  adapter: 'script',
  modulePath: '../../scraper/headout/script.js',
  companyCareerPage: 'https://www.headout.com/careers/',
  companyDomain: 'headout.com',
  atsPlatform: 'greenhouse',
  countryFilter: 'India',
  paginationStrategy: 'verified-first-party-careers-page-plus-multi-board-greenhouse-jobs-api',
  extractionStrategy:
    'verified-first-party-careers-page+verified-open-roles-loader+multi-board-greenhouse-jobs-api+india-location-filter',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  greenhouseBoardSlugs: ['headoutcareers', 'headoutreferrals'],
  verifiedOn: '2026-08-15',
  verifiedSurfaceSummary:
    'Verified on Saturday, August 15, 2026 that https://www.headout.com/careers/ remains the live first-party Headout careers page, that it now loads its open-roles JavaScript chunks from the first-party asset host https://assets.headout.com/hobrandpages/_next/static/chunks/, and that those chunks still reference the public Greenhouse boards headoutcareers and headoutreferrals. The live Greenhouse jobs API still exposes India roles including Analytics Manager, Product in Bengaluru, Associate/Senior Associate, Customer Experience in Remote (India), and Data Analyst in Bengaluru.',
  dryRunFile: 'headout/jobs.json',
}

export const HEADOUT_CATALOG = {
  ...LEGACY_HEADOUT_CATALOG,
  atsPlatform: "ashby",
  paginationStrategy: "first-party-roles-and-native-ashby-opening-closing-reconciliation",
  extractionStrategy: "reviewed-active-client-cohort+first-party-roles+native-ashby+native-country-evidence",
  verifiedOn: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  requiresRuntimeVerification: true,
  runtimeVerified: false,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary: "Current https://www.headout.com/careers/ declares reviewed assets.headout.com careers and route-helper programs. The first-party /brand-pages/api/open-roles/ inventory is reconciled with the native Headout Ashby posting API at opening and closing. Native country evidence, full company coverage and lifecycle cleanup remain unqualified where incomplete; historical Greenhouse verification is retained separately and is not a current vacancy count.",
  legacyRecruitmentVerification: {atsPlatform: LEGACY_HEADOUT_CATALOG.atsPlatform, paginationStrategy: LEGACY_HEADOUT_CATALOG.paginationStrategy, extractionStrategy: LEGACY_HEADOUT_CATALOG.extractionStrategy, verifiedOn: LEGACY_HEADOUT_CATALOG.verifiedOn, verifiedSurfaceSummary: LEGACY_HEADOUT_CATALOG.verifiedSurfaceSummary},
}

export default HEADOUT_CATALOG

