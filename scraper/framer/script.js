import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCurrentFramerRoles } from './currentPublicRoles.js'

export const SOURCE = "framer"
export const COMPANY = "Framer"
export const CAREERS_URL = "https://www.framer.com/careers/"
export const DISPOSITION = 'runtime-verified-recruitment'
export const run = options => runCurrentFramerRoles(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
