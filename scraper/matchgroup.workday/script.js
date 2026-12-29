import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRemainingRecruitmentBatchSource } from '../../scraper-support/utils/remainingRecruitmentBatch20261103.js'
import { CAREERS, COMPANY, SOURCE, runCurrentMatchGroup } from './currentScope.js'

export { COMPANY, SOURCE }
export const CAREERS_URL = CAREERS
export const DISPOSITION = 'runtime-native-selected-inventory'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Verifies India worksites in the exact Match Group department on the current public Lever board. Other department postings and wider company vacancy totals remain outside this scope.'
export const run = (options = {}) => !options.fetchImpl && !options.transport && (options.fetchPage || options.fetchJson || options.fetchText)
  ? runRemainingRecruitmentBatchSource(SOURCE, options) : runCurrentMatchGroup(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
