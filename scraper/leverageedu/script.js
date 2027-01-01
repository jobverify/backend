import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCurrentLeverageEdu } from './currentNative20261119.js'

export const SOURCE = "leverageedu"
export const COMPANY = "Leverage Edu"
export const CAREERS_URL = "https://leverageedu.com/work-with-us/"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'The current careers client declares the public feed and role-detail route. The scraper reconciles the live feed with the employer schema and records unavailable role pages.'
export const run = options => runCurrentLeverageEdu(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE, { replaceExisting: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
}
