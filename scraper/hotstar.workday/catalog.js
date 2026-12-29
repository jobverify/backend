import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Verified on December 29, 2026 that https://www.hotstar.com/ redirects to the JioHotstar India landing and the JioStar portfolio confirms the brand and declares https://jiostar.wd102.myworkdayjobs.com/JioStar. The public JioHotstar keyword inventory reconciled 119 records across six opening and six closing pages. Native details qualify 115 India roles and the publication filters retain 41. Four details lack sufficient ownership evidence. Company-wide vacancy totals remain unknown.'

export const HOTSTAR_CATALOG = {
  source: 'hotstar',
  companyName: 'Hotstar',
  officialBrandName: 'JioHotstar',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: 'hotstar.workday/jobs.json',
  homepageUrl: 'https://www.hotstar.com/',
  companyCareerPage: 'https://www.jiostar.com/',
  officialWorkdayBoardUrl: 'https://jiostar.wd102.myworkdayjobs.com/JioStar',
  jobsApiUrl: 'https://jiostar.wd102.myworkdayjobs.com/wday/cxs/jiostar/JioStar/jobs',
  verifiedKeyword: 'JioHotstar',
  verifiedJobUrl:
    'https://jiostar.wd102.myworkdayjobs.com/JioStar/job/Bengaluru/Staff-UXR_JR10255',
  verifiedApplyUrl:
    'https://jiostar.wd102.myworkdayjobs.com/JioStar/job/Bengaluru/Staff-UXR_JR10255/apply',
  companyDomain: 'hotstar.com',
  atsPlatform: 'workday',
  countryFilter: 'India',
  paginationStrategy: 'verified-homepage-plus-live-careers-page-plus-keyworded-workday-search',
  extractionStrategy:
    'verified-hotstar-brand-homepage+verified-live-jiostar-page+verified-workday-board+keyworded-workday-jobs-api',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
}

export default HOTSTAR_CATALOG
