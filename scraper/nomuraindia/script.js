import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { runNative } from './nativeCareers.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "nomuraindia"
export const COMPANY = "Nomura India"
export const CAREERS_URL = "https://careers.nomura.com/Nomura/go/Career-Opportunities-India/9050900/"
export const DISPOSITION = "successfactors-rmk-public-native"
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Verifies current public India roles against their published worksite, role detail, posting date and role-specific application control.'

export const run = async (options = {}) => runNative(options)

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
