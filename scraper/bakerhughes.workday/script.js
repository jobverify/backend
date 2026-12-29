import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRecruitmentBatchSource } from '../../scraper-support/utils/recruitmentBatch20261103.js'
import { CAREERS_URL, runCurrentBakerHughes } from './currentPublisher.js'

export const SOURCE = "bakerhughes"
export const COMPANY = "Baker Hughes"
export { CAREERS_URL }
export const DISPOSITION = 'runtime-verified-recruitment'
export const run = (options = {}) => !options.fetchImpl && (options.fetchPage || options.fetchJson || options.fetchText)
  ? runRecruitmentBatchSource(SOURCE, options) : runCurrentBakerHughes(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
