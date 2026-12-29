import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CAREERS_URL, runCurrentExxonMobil } from './currentNative.js'

export const SOURCE = "exxonmobil"
export const COMPANY = "ExxonMobil"
export { CAREERS_URL }
export const DISPOSITION = 'runtime-verified-recruitment'
export const run = options => runCurrentExxonMobil(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
