import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const IVTL_INFOVIEW_TECHNOLOGIES_CATALOG = {
  source: 'ivtlinfoviewtechnologies',
  companyName: 'IVTL Infoview Technologies',
  officialBrandName: 'Works Applications (India)',
  adapter: 'script',
  homepageUrl: 'https://india.worksap.co.jp/',
  companyCareerPage: 'https://india.worksap.co.jp/',
  contactPageUrl: 'https://india.worksap.co.jp/contact/',
  atsPlatform: 'official-homepage-contact-only',
  countryFilter: 'India',
  paginationStrategy: 'first-party-homepage-and-declared-contact-read',
  extractionStrategy: 'verified-works-applications-india+declared-contact-page+coverage-hold',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'india.worksap.co.jp',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-12-29',
  verifiedSurfaceSummary:
    'On December 29, 2026 the registered Works Applications (India) homepage declared its first-party contact page. The visible HR address wai-hr@worksap.co.jp differs from its mailto target hr-office@ivtlinfoview.co.jp. Vacancy inventory and India and company-wide totals remain unknown, and lifecycle cleanup is disabled.',
  modulePath: path.resolve(currentDir, 'script.js'),
  dryRunFile: 'ivtlinfoviewtechnologies/jobs.json',
}

export default IVTL_INFOVIEW_TECHNOLOGIES_CATALOG
