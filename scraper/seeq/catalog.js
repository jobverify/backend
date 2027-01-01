import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {publicWorkableMetadata,PUBLIC_WORKABLE_PROFILES} from '../../scraper-support/native-sources/publicWorkableSources/nativeCareers.js'
import { CAREERS } from './currentBoard.js'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
export const SEEQ_CATALOG = {
  ...publicWorkableMetadata(PUBLIC_WORKABLE_PROFILES.find(profile => profile.source === 'seeq'), {
    adapter: 'script',
    homepageUrl: 'https://www.seeq.com/',
    companyDomain: 'seeq.com',
    parser: 'custom-script',
    normalizationProfile: 'engineering-default',
    jobsFeedUrl: 'https://apply.workable.com/seeq/jobs.md',
    modulePath: path.join(currentDir, 'script.js'),
    dryRunFile: path.join(currentDir, 'jobs.json'),
  }),
  companyCareerPage: CAREERS,
  backfillMode: 'live-parser',
  zeroResultPolicy: 'evidence-required',
  verifiedOn: '2026-12-30',
  verifiedAt: '2026-12-30T01:26:21.380Z',
  verifiedIndiaJobCount: 0,
  verifiedInventoryStatus: 'verified-empty',
  boardIdentityVerified: true,
  officialBindingVerifiedAt: '2026-12-30T01:26:21.380Z',
  bindingEvidence: {
    verified: true,
    checkedAt: '2026-12-30T01:26:21.380Z',
    officialURL: CAREERS,
    matchedLinks: ['https://apply.workable.com/seeq/'],
  },
  verificationDisposition: 'registered-public-board-India-inventory-verified',
  latestPublicInventoryCheck: {
    observedAt: '2026-12-30T01:26:21.380Z',
    publishedRecords: 22,
    verifiedWorksiteRecords: 22,
    indiaJobs: 0,
  },
  paginationStrategy: 'paired-workable-widget-and-markdown-rosters',
  extractionStrategy: 'owned-posting-worksites-and-public-role-details',
  verifiedSurfaceSummary: 'Seeq’s careers page declares its public Workable board. Two complete roster reads matched 22 native posting records. The worksite records for all 22 postings confirmed zero India jobs on this board.',
}
export const VERIFIED_SURFACE_SUMMARY=SEEQ_CATALOG.verifiedSurfaceSummary
export default SEEQ_CATALOG
