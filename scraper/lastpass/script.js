import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCurrentLastpassPublicFeed } from './currentPublicFeed.js'

export const SOURCE = "lastpass"
export const COMPANY = "LastPass"
export const CAREERS_URL = "https://www.lastpass.com/de/company/careers"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Current public careers loader, native jobs and country offices are reconciled and rechecked on every run.'
export const run = options => runCurrentLastpassPublicFeed(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
