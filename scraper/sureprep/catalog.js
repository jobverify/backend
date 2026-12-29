import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const SUREPREP_CATALOG = {
  source: 'sureprep',
  companyName: 'SurePrep',
  adapter: 'script',
  modulePath: path.join(currentDir, 'script.js'),
  companyCareerPage: 'https://sureprep.com/',
  companyDomain: 'sureprep.com',
  homepageUrl: 'https://tax.thomsonreuters.com/en/sureprep',
  evidenceUrl: 'https://tax.thomsonreuters.com/en/sureprep',
  loginUrl: 'https://production.sureprep.com/',
  parentCareersUrl: 'https://www.thomsonreuters.com/en/careers',
  officialBrandName: 'SurePrep',
  officialProductTitle: 'SurePrep 1040 tax workflow automation solutions | Thomson Reuters',
  officialLoginTitle: 'SurePrep FileRoom Login',
  officialLoginProvider: 'Thomson Reuters Account',
  atsPlatform: 'official-thomson-reuters-careers-handoff',
  countryFilter: 'India',
  paginationStrategy: 'exact-sureprep-product-to-declared-thomson-reuters-careers',
  extractionStrategy:
    'current-thomson-reuters-careers-sureprep-employer-scope-hold',
  verifiedOn: '2026-12-29',
  verifiedPublicJobCount: null,
  verifiedIndiaJobCount: null,
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  authoritativeCurrentPublication: true,
  verifiedSurfaceSummary:
    'The exact SurePrep domain redirects to its Thomson Reuters product page at https://tax.thomsonreuters.com/en/sureprep. The product page declares the Thomson Reuters group Careers publisher. Current SurePrep vacancy authority and totals remain unknown.',
}

export default SUREPREP_CATALOG
