import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { runNativeFinix } from './nativeRun.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "finix"
export const COMPANY = "Finix"
export const CAREERS_URL = 'https://finix.com/careers'
export const DISPOSITION = 'public-Lever-native-scope-with-partial-preservation'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'The official Finix careers page declares its Lever board. The board and both native feeds matched 23 posting IDs. Five individual JobPosting models leave the Remote country blank. The current India and wider vacancy totals remain unknown, and lifecycle cleanup is disabled.'

export const run = options => runNativeFinix(options)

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
