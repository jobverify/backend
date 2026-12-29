import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const FRAAZO_CATALOG = {
  source: 'fraazo',
  companyName: 'Fraazo',
  officialBrandName: 'Fraazo',
  adapter: 'script',
  homepageUrl: 'https://fraazo.com/',
  landingUrl: 'https://fraazo.com/lander',
  wwwHomepageUrl: 'https://www.fraazo.com/',
  companyCareerPage: 'https://fraazo.com/careers',
  wwwCareerPageUrl: 'https://www.fraazo.com/careers',
  jobsUrl: 'https://fraazo.com/jobs',
  wwwJobsUrl: 'https://www.fraazo.com/jobs',
  robotsUrl: 'https://fraazo.com/robots.txt',
  wwwRobotsUrl: 'https://www.fraazo.com/robots.txt',
  sitemapUrl: 'https://fraazo.com/sitemap.xml',
  wwwSitemapUrl: 'https://www.fraazo.com/sitemap.xml',
  timeoutProbeUrls: [
    'https://fraazo.com/',
    'https://www.fraazo.com/',
    'https://fraazo.com/careers',
    'https://www.fraazo.com/careers',
    'https://fraazo.com/career',
    'https://www.fraazo.com/career',
    'https://fraazo.com/jobs',
    'https://www.fraazo.com/jobs',
    'https://fraazo.com/join-us',
    'https://www.fraazo.com/join-us',
    'https://fraazo.com/openings',
    'https://www.fraazo.com/openings',
    'https://fraazo.com/work-with-us',
    'https://www.fraazo.com/work-with-us',
    'https://fraazo.com/robots.txt',
    'https://www.fraazo.com/robots.txt',
    'https://fraazo.com/sitemap.xml',
    'https://www.fraazo.com/sitemap.xml',
  ],
  companyDomain: 'fraazo.com',
  atsPlatform: 'official-company-site-unresolved-listing-contract',
  countryFilter: 'India',
  paginationStrategy: 'verified-homepage-and-declared-landing-page',
  extractionStrategy:
    'reviewed-homepage-handoff+reviewed-parking-shell+unknown-vacancy-inventory',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'The configured Fraazo homepage at https://fraazo.com/ declares https://fraazo.com/lander. Both returned HTTP 200, and the landing page is a parking shell. A current employer careers authority and company vacancy totals remain unknown. The timeout probe URLs record earlier history.',
  dryRunFile: 'fraazo/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default FRAAZO_CATALOG
