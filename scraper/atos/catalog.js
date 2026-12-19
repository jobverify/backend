import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const ATOS_CATALOG = {
  source: 'atos',
  companyName: 'Atos',
  adapter: 'script',
  companyCareerPage: 'https://www.atos.ai/en/careers',
  originalConfiguredCareerPage: 'https://atos.net/en/join-us',
  authoritativeCurrentPublication: true,
  companyDomain: 'atos.net',
  atsPlatform: 'first-party-successfactors-rmk-native-publication',
  countryFilter: 'India',
  paginationStrategy: "typed-country-selected-terminal-native-list-and-full-detail-closing-reconciliation",
  extractionStrategy:
    "owned-corporate-delegation+reviewed-coherent-native-deployment+typed-India-membership+whole-own-criteria",
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  homepageUrl: 'https://atos.net/',
  // Historical widget constants below support legacy parser helpers only.
  legacyWidgetMetadataOnly: true,
  jobsWidgetScriptUrl: 'https://atos.net/wp-content/plugins/jobs-atos-net/js/jobs.js',
  publicJobDetailHost: 'https://jobs.atos.net/',
  verifiedIndiaJobUrl: 'https://jobs.atos.net/job/Bangalore-Accessibility-Certified-Tester/1414521533/',
  officialCorporateURL: 'https://www.atos.ai/',
  officialCorporateCareersURL: 'https://www.atos.ai/en/careers',
  nativeJobsBoardURL: 'https://jobs.atos.net/job/',
  nativeIndiaSelectedURL: "https://jobs.atos.net/search/?createNewAlert=false&q=&locationsearch=&optionsFacetsDD_country=IN&optionsFacetsDD_city=&optionsFacetsDD_customfield2=",
  verifiedOn: '2026-12-07',
  verifiedJobCount: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    "Reviewed public originals on 2026-12-07: the original atos.net root delegates to www.atos.ai, whose careers page delegates to the Atos SuccessFactors native board. Its typed India selection retains 26 original rows; 24 roles have complete own native criteria, one full-description link remains unqualified and one authored workplace remains unconfirmed. Collection requires one exact reviewed root/document/program deployment, complete original criteria and independent opening/closing equality. Native metadata/prose city discrepancies and optional authored email routes are preserved; city/state and the legal employing entity remain unknown. Company totals, complete company scope, rendered application operation and lifecycle cleanup remain unqualified. No company India zero is established.",
  modulePath: path.join(currentDir, 'script.js'),
}

export default ATOS_CATALOG
