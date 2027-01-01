import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { CAREERS, runNative } from './native.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "openprise"
export const COMPANY = "Openprise"
export const CAREERS_URL = CAREERS
export const DISPOSITION = "official-jazzhr-public-roster"
export const VERIFIED_ON = "2026-12-30"
export const VERIFIED_SURFACE_SUMMARY = "The official careers widget and the public JazzHR board agreed on six postings. Native descriptions and worksite data verified three India roles, including two remote listings with explicit India eligibility."

export const run = options => runNative(options)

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
