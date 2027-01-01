import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const NCSI_TECHNOLOGIES_PVT_LTD_CATALOG = {
  source: 'ncsitechnologiespvtltd',
  companyName: 'NCSI Technologies Pvt Ltd',
  officialBrandName: 'NCS India',
  adapter: 'script',
  homepageUrl: 'https://www.ncs.co/en-in/',
  companyCareerPage: 'https://www.ncs.co/en-in/careers/',
  jobsBoardUrl: 'https://careers.in.ncs-i.com/ncsi/jobslist',
  atsPlatform: 'zwayam',
  countryFilter: 'India',
  paginationStrategy: 'delegated-official-ncs-india-inventory',
  extractionStrategy: 'official-india-office-identity-and-ncs-native-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'ncs.co',
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T14:44:38.986Z',
  zeroResultPolicy: 'evidence-required',
  verifiedInventoryStatus: 'complete-configured-india-roster',
  lifecycleCleanupAllowed: false,
  sourceScopeComplete: false,
  inventoryDelegation: {
    verified: true, sources: ['ncs'], preservesChildSourceAndCompany: true,
    evidence: { method: 'official-india-office-and-recruiting-portal-delegation', url: 'https://www.ncs.co/en-in/about-us/regional-offices/' },
  },
  latestPublicInventoryCheck: {
    observedAt: '2026-12-30T14:43:30.958Z',
    completedAt: '2026-12-30T14:44:38.986Z',
    publishedRecords: 29,
    verifiedIndiaRoles: 29,
    heldRecords: 0,
    closingRosterReconciled: true,
    configuredIndiaBoardComplete: true,
    publicApiIntervalMs: 500,
    publicApiReads: 124,
    publishableIndiaRoles: 26,
  },
  lastInterruptedPublicInventoryCheck: {
    observedAt: '2026-12-30T13:03:15.920Z',
    completedAt: '2026-12-30T13:03:23.311Z',
    publishedRecords: 29,
    verifiedIndiaRoles: 15,
    closingRosterReconciled: false,
    accessDeniedStatus: 403,
    publishableIndiaRoles: null,
  },
  verifiedSurfaceSummary:
    'The registered NCSI entry confirmed the official Pune office and its shared NCS India recruiting channel. Both roster reads verified all 29 postings on that board. Roles retain the NCS publisher identity.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default NCSI_TECHNOLOGIES_PVT_LTD_CATALOG
