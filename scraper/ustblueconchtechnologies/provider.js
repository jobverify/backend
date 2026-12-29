import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const provider = {
  source: 'ustblueconchtechnologies',
  companyName: 'UST BlueConch Technologies',
  officialBrandName: 'UST BlueConch',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  companyCareerPage: 'https://www.ust.com/en/careers',
  blueconchReferenceUrl:
    'https://www.ust.com/en/who-we-are/ust-newsroom/ust-blueconch-wins-excellence-award-for-best-security-practices-in-it-ites-sector',
  blueconchBrandUrl: 'https://www.ust.com/blueconch',
  productEngineeringUrl: 'https://www.ust.com/en/engineering/product-engineering',
  companyDomain: 'ust.com',
  atsPlatform: 'generic-parent-company-careers-page',
  countryFilter: 'India',
  paginationStrategy: 'verified-blueconch-reference-and-first-party-engineering-redirects',
  extractionStrategy: 'verified-blueconch-reference+ust-engineering-handoff+scoped-vacancy-hold',
  parser: 'custom-script',
  authoritativeCurrentPublication: true,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  normalizationProfile: 'engineering-default',
  dryRunFile: 'ustblueconchtechnologies/jobs.json',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026, the UST careers page and the official BlueConch newsroom article returned HTTP 200. The article identifies BlueConch as a UST product and platform engineering arm. Its published BlueConch route resolved through five first-party redirects to the current UST Product Engineering services page. The verified pages do not declare a separate BlueConch hiring inventory. BlueConch vacancy totals remain unknown for India and company-wide scope, with lifecycle cleanup disabled.',
}

export default provider
