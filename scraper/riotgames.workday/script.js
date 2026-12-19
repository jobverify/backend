import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {CURRENT_CAREERS_URL,runCurrentRiotPublicInventory} from './currentPublicInventory.js'

export const SOURCE = "riotgames"
export const COMPANY = "Riot Games"
export const CAREERS_URL = CURRENT_CAREERS_URL
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Current public careers model, visible rows and total must reconcile across opening and closing reads; all native countries must be explicit.'
export const run = options => runCurrentRiotPublicInventory(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
