import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createOfficialAtsRecoveryScraper } from '../../scraper-support/utils/officialAtsRecovery.js'
import { PROVIDER_METADATA as provider } from './catalog.js'
import { CAREERS_URL, runBlockchainBoard } from './currentNative.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const SOURCE = provider.source
export const COMPANY = provider.companyName
export { CAREERS_URL }
export const DISPOSITION = 'runtime-official-ats-recovery'
export const run = (options = {}) => options.fetchPage || options.fetchJson
  ? createOfficialAtsRecoveryScraper(provider).run(options)
  : runBlockchainBoard(provider, options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
