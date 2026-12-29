import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRemainingRecruitmentBatchSource } from '../../scraper-support/utils/remainingRecruitmentBatch20261103.js'
import { runCurrentMonzo } from './currentBoard.js'

export const SOURCE = "monzo"
export const COMPANY = "Monzo"
export const CAREERS_URL = "https://monzo.com/careers?gh_jid=6369658"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Current extraction is implemented; complete and empty company inventories remain unverified.'
export const run = (options = {}) => !options.fetchImpl && (options.fetchPage || options.fetchJson || options.fetchText)
  ? runRemainingRecruitmentBatchSource(SOURCE, options) : runCurrentMonzo(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
