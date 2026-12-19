import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCurrentAnkrNativeEmpty } from './currentNativeEmpty.js'

export const SOURCE = "ankr"
export const COMPANY = "Ankr"
export const CAREERS_URL = "https://ankr-pbc.breezy.hr/"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_SURFACE_SUMMARY = 'Current corporate careers handoff and native Ankr PBC simple portal; translated authoritative empty state with stable closing reads.'
export const run = options => runCurrentAnkrNativeEmpty(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
