import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CAREERS_URL, runCurrentDbtDelegation } from './currentDelegation.js'

export const SOURCE = "dbtlabs"
export const COMPANY = "dbt Labs"
export { CAREERS_URL }
export const DISPOSITION = 'runtime-verified-recruitment'
export const run = options => runCurrentDbtDelegation(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, 'fivetran')
}
