import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const FRONTEGG_CATALOG = {
  source: 'frontegg',
  companyName: 'Frontegg',
  officialBrandName: 'Frontegg',
  adapter: 'script',
  homepageUrl: 'https://frontegg.com/',
  companyCareerPage: 'https://frontegg.com/careers',
  verifiedJobDetailUrl: null,
  companyDomain: 'frontegg.com',
  atsPlatform: 'official-company-site',
  countryFilter: 'India',
  paginationStrategy: 'complete-unfiltered-public-openings-section-with-closing-read',
  extractionStrategy: 'current-authored-empty-state+declared-client-and-sdk-validation+stable-closing-reads',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'The current first-party Frontegg careers page at https://frontegg.com/careers exposes an unfiltered Current openings section with an explicit empty state. The declared careers client, Comeet configuration/plugin and SDK are inspected as syntax; the SDK has no active widget on this page. Current page and program closing reads must agree before the public inventory qualifies as empty. Reappearing roles or another channel require renewed current verification; country is never assigned from the catalog filter.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'frontegg/jobs.json',
}

export default FRONTEGG_CATALOG
