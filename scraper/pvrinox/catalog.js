import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PVR_INOX_CATALOG = {
  source: 'pvrinox',
  companyName: 'PVR INOX',
  officialBrandName: 'PVR INOX',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  homepageUrl: 'https://www.pvrcinemas.com/',
  companyCareerPage: 'https://www.pvrcinemas.com/careers-us',
  careerRouteUrls: [
    'https://www.pvrcinemas.com/careers-us',
    'https://www.pvrcinemas.com/career',
    'https://www.pvrcinemas.com/careers',
  ],
  companyDomain: 'pvrcinemas.com',
  atsPlatform: 'official-company-site-unresolved-listing-contract',
  countryFilter: 'India',
  paginationStrategy: 'verified-careers-route-and-declared-client',
  extractionStrategy:
    'verified-generic-career-intake-with-unknown-vacancy-inventory',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  dryRunFile: 'pvrinox/jobs.json',
  authoritativeCurrentPublication: true,
  zeroResultPolicy: 'evidence-required',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary:
    'The official https://www.pvrcinemas.com/careers-us route declares the PVR INOX client and its reviewed Careers component. The component publishes one generic resume intake for contact details, department and PDF upload. Employer vacancy totals remain unknown and lifecycle cleanup is disabled.',
}

export default PVR_INOX_CATALOG
