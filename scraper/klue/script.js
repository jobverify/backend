import path from 'node:path'
import { fileURLToPath } from 'node:url'
import provider from './catalog.js'
import { runCurrentKluePublicFeed } from './currentPublicFeed.js'

export const SOURCE = "klue"
export const COMPANY = "Klue"
export const CAREERS_URL = "https://klue.com/careers"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = provider.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = provider.verifiedSurfaceSummary
export const run = options => runCurrentKluePublicFeed(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
