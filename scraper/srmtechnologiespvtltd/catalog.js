import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026 the first-party SRM Technologies homepage published View Open Roles to its branded Zoho board. The configured board and public API reconciled 25 role identities, including 17 with verified India details. One role has a worksite discrepancy between the card and API. Wider company totals remain unknown, and lifecycle cleanup is disabled.'

export const SRM_TECHNOLOGIES_PVT_LTD_CATALOG = {
  source: 'srmtechnologiespvtltd',
  companyName: 'SRM Technologies Pvt.Ltd',
  officialBrandName: 'SRM Technologies',
  adapter: 'script',
  homepageUrl: 'https://www.srmtech.com/',
  companyCareerPage: 'https://www.srmtech.com/',
  careersPortalUrl: 'https://careers.srmtech.com/jobs/Careers',
  careersApiUrl: 'https://careers.srmtech.com/recruit/v2/public/Job_Openings?pagename=Careers&source=CareerSite',
  candidatePortalUrl: 'https://careers.srmtech.com/candidateportal',
  companyDomain: 'srmtech.com',
  atsPlatform: 'zoho-recruit',
  countryFilter: 'India',
  paginationStrategy: 'homepage-handoff+native-board-roster+closing-reconciliation',
  extractionStrategy:
    'verified-homepage-handoff+bound-zoho-roster+verified-india-role-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedPublicPostingCount: 25,
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'srmtechnologiespvtltd/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default SRM_TECHNOLOGIES_PVT_LTD_CATALOG
