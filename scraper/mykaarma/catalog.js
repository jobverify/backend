import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const MYKAARMA_CATALOG = {
  source: 'mykaarma',
  companyName: 'MyKaarma',
  officialBrandName: 'myKaarma',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  homepageUrl: 'https://mykaarma.com/',
  companyCareerPage: 'https://mykaarma.com/careers/',
  officialCareersLandingUrl: 'https://mykaarma.com/careers/',
  ripplingEmbedUrl: 'https://ats.rippling.com/embed/mykaarma/jobs?s=https%3A%2F%2Fmykaarma.com%2Fcareers%2F',
  ripplingBoardUrl: 'https://ats.rippling.com/mykaarma/jobs',
  ripplingBoardSlug: 'mykaarma',
  atsPlatform: 'rippling',
  countryFilter: 'India',
  paginationStrategy: 'rippling-native-pages-opening-and-final-census',
  extractionStrategy: 'verified-first-party-handoff+rippling-native-country-census+own-role-application-and-closing-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'mykaarma.com',
  verifiedOn: '2026-12-06',
  verifiedJobCount: 9,
  verifiedSurfaceSummary:
    'Verified on December 6, 2026 through the registered scraper: https://mykaarma.com/careers/ declares the mykaarma Rippling board and public embed at https://ats.rippling.com/embed/mykaarma/jobs?s=https%3A%2F%2Fmykaarma.com%2Fcareers%2F. Two complete unfiltered pages contain 24 location rows and 18 unique vacancies, with 9 typed India jobs in NOIDA, India or Remote, IND. All 9 full native role and own application records reconcile with closing details; final pages follow corporate closing. Active declared recruitment handoffs are checked. Company-wide totals and native publication dates remain unknown.',
  dryRunFile: 'mykaarma/jobs.json',
}

export default MYKAARMA_CATALOG
