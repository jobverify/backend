import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MOBILEUM_CATALOG as PROVIDER_METADATA } from './catalog.js'
import { extractCurrentApplicantJobs, hasCurrentCareersSignal, readApplicantInventory, runCurrentApplicant } from './currentApplicant20261206.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const RECRUIT_URL = PROVIDER_METADATA.recruitPageUrl
export { PROVIDER_METADATA }
export const hasOfficialCareersSignal = hasCurrentCareersSignal
export const hasRecruitTableSignal = html => { try { readApplicantInventory(html); return true } catch { return false } }
export const extractJobsFromRecruitHtml = extractCurrentApplicantJobs
export const createMobileumScraper = (defaults = {}) => ({ run: options => runCurrentApplicant({ ...defaults, ...options }) })
export const run = (options = {}) => runCurrentApplicant(options)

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
