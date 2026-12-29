import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const MEDIBUDDY_CATALOG = {
  source: 'medibuddy',
  companyName: 'MediBuddy',
  officialBrandName: 'MediBuddy',
  adapter: 'script',
  companyCareerPage: 'https://www.medibuddy.in/health-services/indore-job-openings',
  companyDomain: 'medibuddy.in',
  atsPlatform: 'first-party-framer-jobs-pages+mixed-public-details',
  countryFilter: 'India',
  paginationStrategy: 'single-first-party-page-per-program',
  extractionStrategy: 'verified-first-party-adverts+declared-public-document-model+scoped-detail-holds',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  firstPartyJobPages: [
    'https://www.medibuddy.in/health-services/indore-job-openings',
    'https://www.medibuddy.in/health-services/medireviva',
  ],
  trakstarJobsHost: 'https://medibuddy.hire.trakstar.com',
  medirevivaApplyUrl: 'https://form.typeform.com/to/lCYKMpLE?typeform-source=www.google.com',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    "MediBuddy's public https://www.medibuddy.in/health-services/indore-job-openings and https://www.medibuddy.in/health-services/medireviva pages showed 17 stable visible adverts on December 29, 2026. The advertised Trakstar role returned an inactive account notice. Direct MediReViva documents verified one role description with unconfirmed worksite geography, two role title conflicts and a terminal HTTP 401. India and company-wide vacancy totals are unknown.",
  modulePath: path.join(currentDir, 'script.js'),
}

export default MEDIBUDDY_CATALOG
