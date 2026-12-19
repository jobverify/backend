import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const LEGACY_DALOOPA_CATALOG = {
  source: 'daloopa',
  companyName: 'Daloopa',
  officialBrandName: 'Daloopa',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'daloopa/jobs.json',
  companyCareerPage: 'https://daloopa.com/careers',
  officialCareersPageUrl: 'https://daloopa.com/careers',
  companyDomain: 'daloopa.com',
  atsPlatform: 'official-company-careers-no-public-open-roles',
  countryFilter: 'India',
  paginationStrategy: 'verified-single-first-party-careers-page-without-public-role-cards',
  extractionStrategy: 'verified-first-party-careers-landing-page-without-public-open-roles',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-07-17',
  verifiedSurfaceSummary:
    'Verified on Friday, July 17, 2026 that https://daloopa.com/careers is a live first-party Daloopa careers landing page with generic recruiting copy and Request a Demo / Create Free Account / Log In calls to action, but no public open role cards, no same-domain job detail links, and no trustworthy batch-safe public jobs contract.',
}

export const DALOOPA_CATALOG = {
  ...LEGACY_DALOOPA_CATALOG,
  modulePath: path.resolve(currentDir, 'nativeData20261115.js'),
  atsPlatform: 'mynexthire-native-data',
  paginationStrategy: 'complete-current-native-array;bounded-explicit-india-criteria-data-pairs',
  extractionStrategy: 'whole-native-carriers-and-complete-raw-data-spans;native-criteria-as-data-only',
  parser: 'runtime-native-data-20261115',
  verifiedOn: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  firstParty: false,
  sourceCorporateBindingQualified: false,
  formalLegalEmployerQualified: false,
  sourceActivationComplete: false,
  sourceRenderedCriteriaComplete: false,
  sourceApplicationQualificationComplete: false,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  lifecycleCleanupAllowed: false,
  nativeObservedRecordCount: null,
  nativeQualifiedIndiaCandidateCount: null,
  nativeUnqualifiedCountryCount: null,
  observedEligibleCount: null,
  verifiedSurfaceSummary: 'Runtime reads the current own native client1165/declared Daloopa Private Limited/website daloopa.com and complete native array, retaining original rich/plain criteria and every listing/detail model. Exact reviewed current informational configuration and deployment replica pairs do not widen employer, location, application or rendering authority. Only independently closing supported IndiaRemote candidates are returned as native data; all other current rows remain audited and held. Native approvedOn is approval only; posting/expiry/action/canonical fields remain null. Current company-wide corporate/global/formallegal/program/CSS/rendered/application coverage and cleanup remain unqualified. Counts require actual runtime evidence; historical sample counts are not current inventory.',
}

export default DALOOPA_CATALOG
