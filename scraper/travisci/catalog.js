import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {publicWorkableMetadata,PUBLIC_WORKABLE_PROFILES} from '../../scraper-support/native-sources/publicWorkableSources/nativeCareers.js'
import { BOARD_ALIAS, IMPRINT } from './currentBoard.js'
const currentDir=path.dirname(fileURLToPath(import.meta.url))
const checkedAt = '2026-12-30T09:50:06.716Z'
const board = 'https://apply.workable.com/travisci/'
export const TRAVISCI_CATALOG = {
  ...publicWorkableMetadata(PUBLIC_WORKABLE_PROFILES.find(profile => profile.source === 'travisci'), {
    adapter: 'script',
    homepageUrl: 'https://www.travis-ci.com/',
    companyDomain: 'travis-ci.com',
    parser: 'custom-script',
    normalizationProfile: 'engineering-default',
    workableBoardUrl: board,
    jobsFeedUrl: board + 'jobs.md',
    aboutPageUrl: 'https://www.travis-ci.com/about-us/',
    imprintPageUrl: IMPRINT,
    widgetApiUrl: 'https://apply.workable.com/api/v1/widget/accounts/travisci',
    noPublicJobRouteUrls: ['https://www.travis-ci.com/careers', 'https://www.travis-ci.com/jobs'],
    modulePath: path.join(currentDir, 'script.js'),
    dryRunFile: path.join(currentDir, 'jobs.json'),
  }),
  companyCareerPage: IMPRINT,
  backfillMode: 'live-parser',
  zeroResultPolicy: 'evidence-required',
  verifiedInventoryStatus: 'verified-empty',
  boardIdentityVerified: true,
  officialBindingVerifiedAt: checkedAt,
  bindingEvidence: { verified: true, checkedAt, officialURL: IMPRINT, matchedLinks: [BOARD_ALIAS], boardURL: board },
  runtimeInventoryVerification: true,
  verificationDisposition: 'registered-public-board-inventory-verified',
  latestPublicInventoryCheck: { observedAt: checkedAt, publishedRecords: 0, indiaJobs: 0 },
  paginationStrategy: 'paired-workable-widget-and-markdown-rosters',
  extractionStrategy: 'company-imprint-and-verified-board-redirect+owned-posting-worksites-and-public-role-details',
  verifiedSurfaceSummary: 'The official Travis CI imprint links to its Workable alias. The alias redirected to the matching public board on both reads. Both paired widget and Markdown rosters showed zero published postings on this board.',
}
export const VERIFIED_SURFACE_SUMMARY=TRAVISCI_CATALOG.verifiedSurfaceSummary
export default TRAVISCI_CATALOG
