import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026 the configured https://baserow.io/jobs native array, active cards, declared renderer and closing listing confirmed one public opening. The Product Specialist detail requires residence in Europe, matching its remote worksite. The verified India count is zero for this configured public board. Wider company totals remain unknown.'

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
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: 1,
  verifiedSampleJobTitle: 'Product Specialist - Baserow',
  verifiedSampleJobUrl: 'https://baserow.io/jobs/product-specialist-baserow',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'baserow/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default BASEROW_CATALOG
