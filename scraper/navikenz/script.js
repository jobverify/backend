import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runNavikenzInventory } from './nativeInventory.js'

export const SOURCE = "navikenz"
export const COMPANY = "Navikenz"
export const CAREERS_URL = "https://navikenz.com/careers/"
export const DISPOSITION = 'current-native-recruitment'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Reads current advertised Navikenz card pagination and matching full role pages; whole-employer cleanup remains held.'
export const run = options => runNavikenzInventory(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
