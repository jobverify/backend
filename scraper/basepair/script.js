import path from 'node:path'
import { fileURLToPath } from 'node:url'

import catalog from './catalog.js'
import { collectBasepairCurrentJobs } from './currentFreshteam.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = catalog
export const SOURCE = catalog.source
export const COMPANY = catalog.companyName
export const CAREERS_URL = catalog.companyCareerPage
export const DISPOSITION = catalog.verifiedInventoryStatus
export const VERIFIED_ON = catalog.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = catalog.verifiedSurfaceSummary

export const run = collectBasepairCurrentJobs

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
