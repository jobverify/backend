import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRemainingRecruitmentBatchSource } from '../../scraper-support/utils/remainingRecruitmentBatch20261103.js'
import { CAREERS, COMPANY, SOURCE, runCurrentSanten } from './currentBoard.js'

export { COMPANY, SOURCE }
export const CAREERS_URL = CAREERS
export const DISPOSITION = 'runtime-native-selected-inventory'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Verifies the publisher-linked SmartRecruiters primary India country selection at runtime. Employer-wide recruitment and other remote work locations remain unverified.'
export const run = (options = {}) => !options.fetchImpl && !options.transport && (options.fetchPage || options.fetchJson || options.fetchText)
  ? runRemainingRecruitmentBatchSource(SOURCE, options) : runCurrentSanten(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
