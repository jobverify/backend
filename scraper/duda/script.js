import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCurrentCareers, SOURCE } from './currentCareers.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
export { SOURCE, COMPANY, CAREERS_URL } from './currentCareers.js'
export const DISPOSITION = 'current-employer-bound-greenhouse-inventory'
export const run = runCurrentCareers

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
