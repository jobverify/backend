import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createGcoreScraper } from './native.js'
import PROVIDER_METADATA from './catalog.js'
export { createGcoreScraper, readGcoreEvidence, verifyOfficialHandoff } from './native.js'
export { PROVIDER_METADATA }

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "gcore"
export const COMPANY = "Gcore"
export const CAREERS_URL = 'https://gcore.com/careers'
export const DISPOSITION = 'current-declared-native-inventory'
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

export const run = async (options = {}) => createGcoreScraper(options).run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
