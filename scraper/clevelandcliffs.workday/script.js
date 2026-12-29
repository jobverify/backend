import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { company, home, runCurrentClevelandCliffs, source } from './currentPublisher.js'

export const SOURCE = source
export const COMPANY = company
export const CAREERS_URL = home
export const DISPOSITION = 'current-native-public-inventory'
export const run = runCurrentClevelandCliffs

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
