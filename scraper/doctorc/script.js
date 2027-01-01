import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createVerifiedRecruitmentScraper } from '../../scraper-support/utils/verifiedRecruitment.js'
import provider from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "doctorc"
export const COMPANY = "DoctorC"
export const CAREERS_URL = "https://doctorc.in/jobs/"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = provider.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = provider.verifiedSurfaceSummary

const scraper = createVerifiedRecruitmentScraper({
  ...provider,
  officialHomepageUrl: CAREERS_URL,
  requireCorporateIdentityMatch: true,
  requireNativeEmployerName: true,
})

export const { run } = scraper

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
