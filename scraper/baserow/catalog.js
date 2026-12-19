import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'The December 6, 2026 current native contract binds the complete JobsListingPage.jobs array to its active rendered cards and the declared full-array renderer. Its one public Product Specialist role is Remote — Europe and the full required criteria explicitly require residence in Europe. The reader validates every native detail and closing inventory before certifying the India slice; unknown residence, missing criteria, changed scope or incomplete reads retain a coverage hold.'

export const BASEROW_CATALOG = {
  source: 'baserow',
  companyName: 'Baserow',
  officialBrandName: 'Baserow',
  adapter: 'script',
  companyCareerPage: 'https://baserow.io/jobs',
  companyDomain: 'baserow.io',
  atsPlatform: 'official-first-party-jobs-page',
  countryFilter: 'India',
  paginationStrategy: 'declared-full-native-array-active-card-reconciliation-and-closing-inventory',
  extractionStrategy:
    'current-Nuxt-page-native-array+reviewed-full-array-renderer+all-active-details+mandatory-residence-proof',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedPublicJobCount: 1,
  verifiedSampleJobTitle: 'Product Specialist - Baserow',
  verifiedSampleJobUrl: 'https://baserow.io/jobs/product-specialist-baserow',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'baserow/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default BASEROW_CATALOG
