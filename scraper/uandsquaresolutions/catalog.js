import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Verified on December 28, 2026 that http://www.udsquare.com/ declares http://www.mspsquare.com/, which redirects through https://www.mspsquare.com/ to the current canonical https://mspsquare.com/. Its branded homepage exposes Services, About, Why MSP Square and Contact navigation without a public careers or vacancies link. The configured publisher provides no India or company-wide vacancy total.'

export const U_AND_D_SQUARE_SOLUTIONS_CATALOG = {
  source: 'uandsquaresolutions',
  companyName: 'U&D Square Solutions',
  officialBrandName: 'U&D Square Solutions',
  adapter: 'script',
  homepageUrl: 'http://www.udsquare.com/',
  companyCareerPage: 'http://www.udsquare.com/',
  redirectTargetUrl: 'https://mspsquare.com/',
  companyDomain: 'udsquare.com',
  atsPlatform: 'redirected-first-party-homepage-contract',
  countryFilter: 'India',
  paginationStrategy: 'verified-domain-redirect-chain-plus-declared-publisher-pages',
  extractionStrategy: 'verified-msp-square-publisher-and-declared-hiring-evidence',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  verifiedOn: '2026-12-28',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'uandsquaresolutions/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default U_AND_D_SQUARE_SOLUTIONS_CATALOG
