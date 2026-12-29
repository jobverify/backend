import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const VERIFIED_SURFACE_SUMMARY =
  'Verified on Saturday, August 15, 2026 that https://www.madstreetden.com/careers/ remained the first-party careers page, with a Darwinbox handoff, an Invalid Url response from https://www.madstreetden.com/api/joblist.php, and a raw shell or branded stub at the Darwinbox board https://msd.darwinbox.in/ms/candidatev2/main/careers/allJobs. The historical browser capture displayed "No jobs found". On December 29, 2026 the exact configured first-party careers URL returned an HTTP 200 access challenge. Current India and company-wide vacancy totals remain unknown.'

export const MAD_STREET_DEN_CATALOG = {
  source: 'madstreetden',
  companyName: 'Mad Street Den',
  officialBrandName: 'Mad Street Den',
  adapter: 'script',
  homepageUrl: 'https://www.madstreetden.com/',
  companyCareerPage: 'https://www.madstreetden.com/careers/',
  jobListApiUrl: 'https://www.madstreetden.com/api/joblist.php',
  officialCareersHandoffUrl: 'https://msd.darwinbox.in/ms/candidate/careers/others?apply=1',
  darwinboxPublicBoardUrl: 'https://msd.darwinbox.in/ms/candidatev2/main/careers/allJobs',
  companyDomain: 'madstreetden.com',
  atsPlatform: 'official-company-careers-empty-board',
  countryFilter: 'India',
  paginationStrategy: 'verified-careers-page-plus-joblist-401-plus-darwinbox-board-validation',
  extractionStrategy:
    'verified-first-party-careers-page+verified-joblist-invalid-url-response+verified-darwinbox-empty-signal-or-shell-return-empty',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  authoritativeCurrentPublication: true,
  verifiedOn: '2026-08-15',
  verifiedSurfaceSummary: VERIFIED_SURFACE_SUMMARY,
  dryRunFile: 'madstreetden/jobs.json',
  modulePath: path.resolve(currentDir, 'script.js'),
}

export default MAD_STREET_DEN_CATALOG
