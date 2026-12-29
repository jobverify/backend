import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const GURU99_CATALOG = {
  source: 'guru99',
  companyName: 'Guru99',
  officialBrandName: 'Guru99',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  homepageUrl: 'https://www.guru99.com/',
  companyCareerPage: 'https://www.guru99.com/about-us',
  contactPageUrl: 'https://www.guru99.com/contact-us',
  termsUrl: 'https://www.guru99.com/terms-of-service',
  careerContentSiteUrl: 'https://career.guru99.com/',
  companyDomain: 'guru99.com',
  atsPlatform: 'official-content-site-no-public-jobs',
  countryFilter: 'India',
  paginationStrategy: 'canonical-about-and-declared-identity-pages',
  extractionStrategy:
    'verified-first-party-company-identity-coverage-gap',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'https://www.guru99.com/about-us declares the company’s current Contact Us and Terms of Use pages at https://www.guru99.com/contact-us and https://www.guru99.com/terms-of-service. The terms identify Guru99 Tech Pvt Ltd. Public vacancy totals remain unknown and lifecycle cleanup is disabled.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default GURU99_CATALOG
