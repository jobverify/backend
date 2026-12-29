import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRemainingRecruitmentBatchSource } from '../../scraper-support/utils/remainingRecruitmentBatch20261103.js'
import { inspectNativeMondelezRole } from '../mondelez.workday/nativeRole20261221.js'
import { collectCurrentMondelez } from '../mondelez.workday/currentNative20261221.js'

export const SOURCE = "mondelezinternational"
export const COMPANY = "Mondelez International"
export const CAREERS_URL = "https://www.mondelezinternational.com/careers/"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Current extraction is implemented; complete and empty company inventories remain unverified.'
export const runLegacy = options => runRemainingRecruitmentBatchSource(SOURCE, options)
export const collectMondelezNative = options => collectCurrentMondelez(options, { source: SOURCE, company: COMPANY })
export const run = collectMondelezNative
export const inspectMondelezNativeRole = input => inspectNativeMondelezRole(input, { source: SOURCE, company: COMPANY })

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
