import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRecruitmentBatchSource } from '../../scraper-support/utils/recruitmentBatch20261103.js'
import { beginCurrentDeadline, captureEntryOptions, checkCurrentEntry } from './currentRead20261220.js'
import { runCurrentHandoff } from './currentHandoff20261220.js'

export const SOURCE = "firmenich"
export const COMPANY = "Firmenich"
export const CAREERS_URL = "https://careers.dsm-firmenich.com/en/careers.html"
export const DISPOSITION = 'runtime-verified-recruitment'
const runHistorical = options => runRecruitmentBatchSource(SOURCE, options)
export const run = async (options = {}) => {
  const entry = beginCurrentDeadline(), captured = captureEntryOptions(options, entry)
  if (captured.fetchPage !== undefined || captured.fetchJson !== undefined) {
    if (![captured.fetchPage, captured.fetchJson].every(value => value === undefined || typeof value === 'function') || captured.fetchImpl !== undefined || captured.fetchText !== undefined) {
      throw new TypeError('Firmenich historical diagnostics require isolated explicit page/JSON callbacks')
    }
    const jobs = await runHistorical(options)
    checkCurrentEntry(entry, captured.sourceTimeoutMs ?? 120000, captured.signal); return jobs
  }
  return runCurrentHandoff(captured, entry)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
