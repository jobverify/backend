import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Verified on December 29, 2026 that the exact Careers origin and declared Coda redirects reach the Nektar.ai Open Roles document on docs.superhuman.com. The document publishes culture and contact copy. Current vacancy totals remain unknown.'

export const NEKTAR_AI_CATALOG = {
  source: 'nektarai',
  companyName: 'Nektar AI',
  officialBrandName: 'Nektar.ai',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  homepageUrl: 'https://nektar.ai/',
  companyCareerPage: 'https://nektar.ai/careers/',
  companyDomain: 'nektar.ai',
  officialOpenRolesUrl: 'https://coda.io/@anusha-laksh/open-roles-for-website-publication',
  currentOpenRolesUrl: 'https://docs.superhuman.com/@anusha-laksh/open-roles-for-website-publication',
  officialApplyFormUrl: 'https://coda.io/form/Kick-start-your-career-with-us_dfLGyijCu1N',
  atsPlatform: 'official-careers-coda-public-document',
  countryFilter: 'India',
  paginationStrategy: 'exact-careers-coda-superhuman-handoffs',
  extractionStrategy: 'current-open-roles-document-discovery-scope-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  authoritativeCurrentPublication: true,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default NEKTAR_AI_CATALOG
