import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const HIVER_CATALOG = {
  source: 'hiver',
  authoritativeCurrentPublication: true,
  companyName: 'Hiver',
  officialBrandName: 'Hiver',
  adapter: 'script',
  companyCareerPage: 'https://hiverhq.com/careers',
  officialPinpointBoardUrl: 'https://hiverhq.pinpointhq.com/',
  pinpointPostingsUrl: 'https://hiverhq.pinpointhq.com/postings.json',
  pinpointRssUrl: 'https://hiverhq.pinpointhq.com/jobs.rss',
  companyDomain: 'hiverhq.com',
  atsPlatform: 'pinpointhq',
  countryFilter: 'India',
  paginationStrategy: 'bounded-native-opening-closing-reconciliation',
  extractionStrategy:
    'corporate-delegation+reviewed-coherent-native-deployment+whole-original-typed-india-criteria+closing-reconciliation',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-18',
  verifiedJobCount: null,
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'Reviewed on 2026-12-18: the official corporate careers page delegates to its Pinpoint board. The retained native feed contains eight original observations; six own typed India JobPosting pages match the complete authored criteria and hiring conditions. The reader requires the exact reviewed 94033fec native deployment, all eleven whole declared program/style assets, and independent opening/closing equality. Remaining feed rows, complete rendered criteria/application behavior and global or India totals for the company stay unqualified. No company India zero or lifecycle cleanup is authorized.',
  dryRunFile: 'hiver/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default HIVER_CATALOG
