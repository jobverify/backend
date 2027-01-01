import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  "Arcadia's company history confirms that Urjanet recruiting is integrated into Arcadia. The December 30 delegated run retained 12 India listings with Arcadia's original posting identities. Rippling returned HTTP 403 for the native role details."

export const URJANET_ENERGY_SOLUTIONS_CATALOG = {
  source: 'urjanetenergysolutions',
  companyName: 'Urjanet Energy Solutions',
  officialBrandName: 'Arcadia',
  canonicalSource: 'arcadia',
  adapter: 'script',
  homepageUrl: 'https://www.arcadia.com/',
  companyCareerPage: 'https://www.arcadia.com/careers',
  companyDomain: 'arcadia.com',
  atsPlatform: 'rippling-first-party-feed',
  countryFilter: 'India',
  paginationStrategy: 'canonical-arcadia-public-inventory',
  extractionStrategy: 'verified-arcadia-company-history-and-canonical-careers-delegation',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  zeroResultPolicy: 'coverage-gap',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: null,
  latestPublicInventoryCheck: {
    verifiedAt: '2026-12-30T16:06:28.376Z',
    delegatedSource: 'arcadia',
    verifiedIndiaListings: 12,
    verifiedIndiaDetails: 0,
    nativeBoardHttpStatus: 403,
  },
  inventoryDelegation: {
    verified: true, sources: ['arcadia'], preservesChildSourceAndCompany: true,
    evidence: { method: 'official-arcadia-acquisition-and-careers-delegation', url: 'https://www.arcadia.com/about-us/company-history' },
  },
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'urjanetenergysolutions/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default URJANET_ENERGY_SOLUTIONS_CATALOG
