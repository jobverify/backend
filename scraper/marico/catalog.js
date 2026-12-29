import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Verified on December 28, 2026 that Marico India’s Work With Us page links to https://marico.turbohire.co/. Its declared TurboHire career board reported zero advertised vacancies in the unfiltered public inventory. Company-wide totals are unverified.'

export const MARICO_CATALOG = {
  source: 'marico',
  companyName: 'Marico',
  officialBrandName: 'Marico Limited',
  adapter: 'script',
  homepageUrl: 'https://marico.com/',
  companyCareerPage: 'https://marico.com/india/careers/work-with-us',
  publicBoardUrl: 'https://marico.turbohire.co/',
  companyDomain: 'marico.com',
  atsPlatform: 'turbohire',
  countryFilter: 'India',
  paginationStrategy: 'unfiltered-turbohire-career-board-with-closing-validation',
  extractionStrategy: 'verified-first-party-handoff-and-configured-turbohire-inventory',
  authoritativeCurrentPublication: true,
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'marico/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default MARICO_CATALOG
