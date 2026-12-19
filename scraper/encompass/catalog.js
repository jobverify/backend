import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const ENCOMPASS_CATALOG = {
  source: 'encompass',
  companyName: 'Encompass',
  officialBrandName: 'Encompass Corporation',
  adapter: 'script',
  homepageUrl: 'https://www.encompasscorporation.com/',
  companyCareerPage: 'https://www.encompasscorporation.com/careers/',
  careersEntryUrl: 'https://www.encompasscorporation.com/careers',
  careersPageUrl: 'https://www.encompasscorporation.com/careers/',
  officialPinpointBoardUrl: 'https://encompass.pinpointhq.com/',
  pinpointPostingsUrl: 'https://encompass.pinpointhq.com/postings.json',
  pinpointRssUrl: 'https://encompass.pinpointhq.com/jobs.rss',
  verifiedFirstPartyUrls: [
    'https://www.encompasscorporation.com/',
    'https://www.encompasscorporation.com/careers',
    'https://www.encompasscorporation.com/careers/',
  ],
  linkedCareerUrls: [
    'https://encompass.pinpointhq.com/#js-careers-jobs-block',
    'https://encompass.pinpointhq.com/',
    'https://encompass.pinpointhq.com/postings.json',
    'https://encompass.pinpointhq.com/jobs.rss',
  ],
  companyDomain: 'encompasscorporation.com',
  atsPlatform: 'pinpointhq',
  countryFilter: 'India',
  paginationStrategy: 'current-unfiltered-pinpoint-opening-closing-feed',
  extractionStrategy:
    'active-employer-handoff+active-pinpoint-component+complete-unfiltered-feed+verified-empty',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'Verified December 6, 2026: the current https://www.encompasscorporation.com/ employer careers link at https://www.encompasscorporation.com/careers/ actively declares https://encompass.pinpointhq.com/#js-careers-jobs-block. Its active unpaginated component has no excluded filters and declares https://encompass.pinpointhq.com/postings.json. Separate opening and closing feeds both return {data:[]}: complete global inventory 0 and no current India listings.',
  dryRunFile: 'encompass/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default ENCOMPASS_CATALOG
