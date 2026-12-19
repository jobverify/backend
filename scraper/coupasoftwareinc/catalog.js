import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const COUPA_SOFTWARE_INC_CATALOG = {
  source: 'coupasoftwareinc',
  companyName: 'Coupa Software Inc',
  officialBrandName: 'Coupa',
  adapter: 'script',
  companyCareerPage: 'https://careers.coupa.com/en/jobs/',
  jobsPageUrl: 'https://careers.coupa.com/en/jobs/',
  companyDomain: 'careers.coupa.com',
  atsPlatform: 'coupa-careers-site',
  countryFilter: 'India',
  paginationStrategy: 'first-party-html-pagination',
  extractionStrategy: 'first-response-access-stop+preserve-first-party-html-job-card-parser',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-06',
  verifiedSurfaceSummary:
    'The December 6, 2026 read of https://careers.coupa.com/en/jobs/ returned HTTP 403, cf-mitigated=challenge, and the Cloudflare "Just a moment..." / "Enable JavaScript and cookies to continue" shell. The source preserves the first response and stops the denied origin. Current inventory remains unknown; the retained jobs parser is used only when the public listing is accessible.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'coupasoftwareinc/jobs.json',
}

export default COUPA_SOFTWARE_INC_CATALOG
