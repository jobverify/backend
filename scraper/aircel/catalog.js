import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AIRCEL_CATALOG = {
  source: 'aircel',
  companyName: 'Aircel',
  adapter: 'script',
  companyCareerPage: 'https://aircel.com/',
  companyDomain: 'aircel.com',
  atsPlatform: 'official-disclosure-homepage-with-unverified-vacancies',
  countryFilter: 'India',
  paginationStrategy: 'registered-official-homepage-only',
  extractionStrategy: 'bounded-publisher-and-disclosure-reference',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-07-15',
  lastPublisherReviewOn: '2026-12-29',
  authoritativeCurrentPublication: true,
  observedDisclosureHrefReference: 'https://aircel.com/0_webportal_2022/nclt.html',
  observedRecruitingDeclaration: false,
  verifiedInventoryStatus: 'coverage-gap',
  verifiedIndiaJobCount: null,
  verifiedPublicJobCount: null,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The exact registered https://aircel.com/ publisher returns HTTP 200 with the Aircel title, website description and a same-host NCLT disclosure reference. The active homepage exposes no recruiting declaration. India and company vacancy totals remain unknown and lifecycle cleanup is disabled.',
  historicalVerifiedSurfaceSummary:
    'Verified on July 15, 2026 that https://aircel.com/ is the live first-party Aircel homepage with the title "Aircel - Moile Service Provider", the homepage exposes only the same-domain link to 0_webportal_2022/nclt.html, and https://aircel.com/careers, https://aircel.com/career, https://aircel.com/jobs, https://aircel.com/join-us, https://aircel.com/openings, https://aircel.com/robots.txt, and https://aircel.com/sitemap.xml all returned 404 during live checks. There is no trustworthy public jobs surface on the first-party Aircel domain.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default AIRCEL_CATALOG
