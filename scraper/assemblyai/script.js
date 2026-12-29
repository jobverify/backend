import path from 'node:path'
import { fileURLToPath } from 'node:url'

import PROVIDER_METADATA from './catalog.js'
import { run as runCurrent } from './currentNative.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "assemblyai"
export const COMPANY = "AssemblyAI"
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const DISPOSITION = 'current-native-role-coverage-gap'
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

export const run = runCurrent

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
