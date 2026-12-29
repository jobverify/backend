import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const IONIC_TRADING_CATALOG = {
  source: 'ionictrading',
  companyName: 'Ionic Trading',
  adapter: 'script',
  companyCareerPage: 'https://ionic.trade/',
  homepageUrl: 'https://ionic.trade/',
  documentationUrl: 'https://dev.api.ionic.trade/docs',
  officialBrandName: 'Ionic',
  productTagline: 'Solana Trading Infrastructure',
  atsPlatform: 'official-company-site-unresolved-listing-contract',
  countryFilter: 'Global',
  paginationStrategy: 'verified-first-party-homepage-only',
  extractionStrategy:
    'verified-product-navigation-and-unknown-vacancy-inventory',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'ionic.trade',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'The current bounded request to https://ionic.trade/ timed out. The historical Ionic marketing page linked product documentation at https://dev.api.ionic.trade/docs. Current employer hiring authority and vacancy totals remain unknown. The adjacent route URLs record earlier history.',
  adjacentRouteUrls: [
    'https://ionic.trade/about',
    'https://ionic.trade/careers',
    'https://ionic.trade/jobs',
    'https://ionic.trade/contact',
  ],
  modulePath: path.join(currentDir, 'script.js'),
  dryRunFile: path.join(currentDir, 'jobs.json'),
}

export default IONIC_TRADING_CATALOG
