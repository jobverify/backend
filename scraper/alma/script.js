import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCurrentAlma } from './currentCollection20261206.js'

export const SOURCE = "alma"
export const COMPANY = "Alma"
export const CAREERS_URL = "https://helloalma.com/careers/"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Current Alma careers delegates to Spring Health. The complete parent corporate/native inventories are reconciled while shared-employer scope and missing native countries remain explicit coverage gaps.'
export const run = options => runCurrentAlma(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
