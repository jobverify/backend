import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const AMICORP_CATALOG = {
  source: 'amicorp',
  companyName: 'Amicorp',
  officialBrandName: 'Amicorp',
  adapter: 'script',
  authoritativeCurrentPublication: true,
  companyCareerPage: 'https://amicorp.com/ami-news/careers/',
  homepageUrl: 'https://amicorp.com/',
  careersPageUrl: 'https://amicorp.com/ami-news/careers/',
  pageSitemapUrl: 'https://amicorp.com/?sitemap=page&sitemap_n=1',
  trustedApplyFormUrl:
    'https://forms.zohopublic.eu/zohopeople40/form/CareerPageForm/formperma/eclRamd2dWW4rbcIcyYbA0ooIb_3CA2MBYGp_56EYyY',
  atsPlatform: 'official-company-careers',
  countryFilter: 'India',
  paginationStrategy: 'single-first-party-careers-page+declared-public-CMS-card-reconciliation+closing-details-and-final-inventory',
  extractionStrategy:
    'verified-first-party-careers-page+declared-published-CMS-record+full-native-detail-pages+explicit-india-workplaces+closing',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'amicorp.com',
  verifiedOn: null,
  verifiedSurfaceSummary:
    'The Amicorp homepage declares https://amicorp.com/ami-news/careers/. Its current role links use /careers/ and are cross-checked against the public WordPress page record explicitly declared in the careers HTML; the old page sitemap no longer contains those role URLs. Runtime binds published CMS identity and every visible native card, then checks explicit India workplaces, complete same-role descriptions and native dates on opening and closing details before final membership. Public role pages declare the shared Zoho public application form, which is not submitted. Native title/date conflicts, unknown countries, inconsistent duplicate cards and samples retain a coverage hold. Historical /ami-news/careers/ detail controls keep their original sitemap path and rejection behavior. Verification is per collection, without a static vacancy count or whole-company absence claim.',
  modulePath: path.join(currentDir, 'script.js'),
}

export default AMICORP_CATALOG
