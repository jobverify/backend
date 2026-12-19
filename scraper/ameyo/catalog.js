import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AMEYO_CATALOG = {
  source: 'ameyo',
  companyName: 'Ameyo',
  adapter: 'script',
  companyCareerPage: 'https://exotel.com/about-us/careers/',
  companyDomain: 'ameyo.com',
  atsPlatform: 'recruiterbox',
  countryFilter: 'India',
  paginationStrategy: 'official-product-redirect+active-recruiterbox2176+opening-closing-final-census',
  extractionStrategy: 'delegated-native-employer+full-native-criteria-application-model+own-workplace-country',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  homepageUrl: 'https://www.ameyo.com/',
  officialCareersHandoffUrl: 'https://exotel.com/careers/',
  upstreamCareersCanonicalUrl: 'https://exotel.com/about-us/careers/',
  openingsApiUrl: 'https://app.recruiterbox.com/widget/2176/openings/',
  verifiedUpstreamJobUrl: 'https://app.recruiterbox.com/widget/2176/opening/708128/',
  verifiedCareers404Urls: [
    'https://www.ameyo.com/careers/',
    'https://www.ameyo.com/jobs/',
  ],
  upstreamCompanyName: 'Exotel Techcom Pvt Ltd',
  currentProductUrl: 'https://exotel.com/ameyo-contact-center-by-exotel/',
  currentCareersHandoffUrl: 'https://exotel.com/about-us/careers/',
  sourceScope: 'official-employer-delegated-current-parent-board',
  lifecycleCleanupAllowed: false,
  verifiedOn: '2026-12-07',
  verifiedSurfaceSummary:
    'Verified on December 7, 2026 that https://www.ameyo.com/ redirects to the employer-owned Ameyo product page, whose Careers link reaches https://exotel.com/about-us/careers/. Active module 20189 delegates to Recruiterbox widget 2176. The public widget/2176/openings/ feed publishes 44 India roles under the actual employer Exotel Techcom Pvt Ltd: 36 explicit native countries and eight resolved only from their own onsite India workplaces. All descriptions, application questions, closing models and final census are retained. Company-wide totals remain unknown and lifecycle cleanup is forbidden. The https://exotel.com/careers/ field is retained for historical callback compatibility.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default AMEYO_CATALOG
