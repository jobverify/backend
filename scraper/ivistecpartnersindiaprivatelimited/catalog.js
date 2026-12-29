import { fileURLToPath } from 'node:url'

const modulePath = fileURLToPath(new URL('./script.js', import.meta.url))

export const IVISTEC_PARTNERS_INDIA_PRIVATE_LIMITED_CATALOG = {
  source: 'ivistecpartnersindiaprivatelimited',
  companyName: 'iVistec Partners India Private Limited',
  officialBrandName: 'Vistec Partners',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  modulePath,
  homepageUrl: 'https://vistecpartners.com/Index.html',
  companyCareerPage: 'https://vistecpartners.com/Index.html',
  companyDomain: 'vistecpartners.com',
  officialAboutPageUrl: 'https://vistecpartners.com/About.html',
  officialContactPageUrl: 'https://vistecpartners.com/Contact-Us.html',
  officialBrandOfficeLocation: 'Noida, India',
  atsPlatform: 'official-company-information-pages',
  countryFilter: 'India',
  paginationStrategy: 'homepage-about-contact-verification',
  extractionStrategy: 'verified-homepage+verified-about+verified-contact+unverified-recruiting-scope',
  verifiedOn: '2026-12-29',
  sourceScopeComplete: false,
  companyIndiaTotal: null,
  companyGlobalTotal: null,
  lifecycleCleanupAllowed: false,
  verifiedSurfaceSummary:
    'The current Vistec Partners homepage declares its About and Contact pages. Contact identifies the Noida office under the Vistec Partners brand. The exact India legal employer and vacancy totals remain unverified, and cleanup is disabled.',
}

export default IVISTEC_PARTNERS_INDIA_PRIVATE_LIMITED_CATALOG
