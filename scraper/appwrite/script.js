import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {runCurrentAppwriteCareers} from './currentCareers.js'

export const SOURCE = "appwrite"
export const COMPANY = "Appwrite"
export const CAREERS_URL = "https://appwrite.io/company"
export const DISPOSITION = 'runtime-verified-recruitment'
export const run = options => runCurrentAppwriteCareers(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
