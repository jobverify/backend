import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {runCurrentCollection} from './collection20261206.js'

export const SOURCE = "island"
export const COMPANY = "Island"
export const CAREERS_URL = "https://www.island.io/careers"
export const DISPOSITION = 'current-configured-public-inventory'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Reconciles both currently published native feeds, their declared merge rules, every own role and a final census. Workplace evidence controls India selection; complete configured inventory is qualified per run.'
export const run = options => runCurrentCollection(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
