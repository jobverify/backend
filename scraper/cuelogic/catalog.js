import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'LTM’s annual report records the merger of Cuelogic Technologies Private Limited into LTIMindtree effective July 11, 2023. LTM’s careers page links to the active RippleHire India board. A verified empty result is scoped to the former Cuelogic employer.'

export const MERGER = {
  formerEmployer: 'Cuelogic Technologies Private Limited',
  successorEmployer: 'LTIMindtree Limited',
  successorSource: 'ltimindtree',
  effectiveOn: '2023-07-11',
  sourceURL: 'https://www.ltm.com/content/dam/ltimcorporatewebsite/annual-report/pdf/consolidated-financial-statements.pdf#page=37',
}

export const CUELOGIC_CATALOG = {
  source: 'cuelogic',
  companyName: 'Cuelogic',
  officialBrandName: 'LTM',
  adapter: 'script',
  homepageUrl: 'https://www.ltm.com/careers',
  companyCareerPage: 'https://www.ltm.com/careers',
  boardUrl: 'https://ltm.ripplehire.com/candidate/',
  companyDomain: 'ltm.com',
  atsPlatform: 'ripplehire-successor-careers',
  countryFilter: 'India',
  paginationStrategy: 'successor-board-paired-control-and-legacy-name-search',
  extractionStrategy:
    'documented-merger+current-successor-ripplehire-india-handoff+paired-native-search',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  successorSource: MERGER.successorSource,
  mergerEvidence: MERGER,
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T00:03:18.265Z',
  verifiedInventoryStatus: 'verified-empty',
  verifiedPublicJobCount: 0,
  verifiedIndiaJobCount: 0,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'cuelogic/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default CUELOGIC_CATALOG
