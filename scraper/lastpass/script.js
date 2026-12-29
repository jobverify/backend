import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CAREERS_URL, runCurrentLastpassPublicFeed } from './currentPublicFeed.js'

export { CAREERS_URL }

export const SOURCE = "lastpass"
export const COMPANY = "LastPass"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = '2026-12-29'
export const VERIFIED_SURFACE_SUMMARY = 'The current LastPass careers loader declares verified jobs and offices feeds. Both renders agree on seven records, including six vacancies and one talent-community entry. The configured collection has zero India vacancies. Wider counts remain unknown and the current location and office disagreement holds cleanup.'
export const run = options => runCurrentLastpassPublicFeed(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
