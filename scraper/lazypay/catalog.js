import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'On December 29, 2026, the LazyPay About page and homepage returned HTTP 200 and identified LazyPay Private Limited as part of PayU. The pages identify PayU Finance India Private Limited as the lending partner. The verified publisher documents declare no LazyPay hiring route or delegated vacancy inventory. India and company-wide vacancy totals remain unknown, with lifecycle cleanup disabled.'

export const LAZYPAY_CATALOG = {
  source: 'lazypay',
  companyName: 'LazyPay',
  officialBrandName: 'LazyPay Private Limited',
  adapter: 'script',
  homepageUrl: 'https://www.lazypay.in/',
  companyCareerPage: 'https://lazypay.in/about-us',
  aboutPageUrl: 'https://lazypay.in/about-us',
  companyDomain: 'lazypay.in',
  atsPlatform: 'official-company-site-no-public-careers',
  countryFilter: 'India',
  paginationStrategy: 'verified-current-about-page-and-homepage',
  extractionStrategy: 'verified-first-party-publisher+separate-payu-affiliation+scoped-vacancy-hold',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'lazypay/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default LAZYPAY_CATALOG
