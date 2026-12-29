import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runNordstromPublicInventory } from './currentPublicInventory.js'

export const SOURCE = "nordstrom"
export const COMPANY = "Nordstrom"
export const CAREERS_URL = "https://careers.nordstrom.com/"
export const DISPOSITION = 'current-first-party-paradox-roster'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'The current public Paradox roster and its typed worksites are checked through closing listing reconciliation. Wider company totals remain unknown.'
export const run = options => runNordstromPublicInventory(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
