import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { INDIA_CAREERS_URL, INDIA_CORPORATE_URL } from './currentIndiaCareers.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PANASONIC_CATALOG = {
  source: 'panasonic',
  companyName: 'Panasonic',
  officialBrandName: 'Panasonic',
  adapter: 'script',
  modulePath: path.resolve(currentDir, 'script.js'),
  companyCareerPage: INDIA_CORPORATE_URL,
  officialIndiaCorporatePageUrl: INDIA_CORPORATE_URL,
  officialCareersHandoffUrl: INDIA_CAREERS_URL,
  officialGlobalCareersUrl: 'https://holdings.panasonic/global/corporate/careers.html',
  companyDomain: 'panasonic.com',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  authoritativeCurrentPublication: true,
  paginationStrategy: 'official-india-corporate-handoff',
  extractionStrategy: 'verified-india-employer-handoff+terminal-tls-coverage-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    `Panasonic India's canonical corporate page declares its local careers portal at ${INDIA_CAREERS_URL}. The certificate-verified public request reached an expired TLS certificate before receiving an HTTP response. India and company-wide vacancy inventories are unknown.`,
  dryRunFile: 'panasonic/jobs.json',
}

export default PANASONIC_CATALOG
