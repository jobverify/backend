import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runNative } from './native.js'
import catalog from './catalog.js'
const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const SOURCE = 'halliburton'
export const COMPANY = 'Halliburton'
export const CAREERS_URL = 'https://careers.halliburton.com/search-jobs'
export const DISPOSITION = catalog.verificationDisposition
export const VERIFIED_ON = catalog.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = catalog.verifiedSurfaceSummary
export const run = (options = {}) => runNative(options)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
