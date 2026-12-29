import { NATIVE_GREENHOUSE_PROFILES } from '../../scraper-support/native-sources/declaredGreenhouse/nativeCareers.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createCountryScopedGreenhouseScraper } from '../../scraper-support/native-sources/declaredGreenhouse/configuredBoardScope.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "banyansoftware"
export const COMPANY = "Banyan Software"
export const CAREERS_URL = 'https://banyansoftware.com/careers'
export const DISPOSITION = 'complete-configured-board'
export const VERIFIED_ON = '2026-12-29'
export const VERIFIED_SURFACE_SUMMARY = 'The Banyan Careers publisher declares the Banyan Greenhouse account. Matching public Greenhouse snapshots and full role reads verified 39 postings and zero India vacancies on the configured board. Company-wide and portfolio totals remain unknown, and cleanup is disabled.'

export const run = options => createCountryScopedGreenhouseScraper(NATIVE_GREENHOUSE_PROFILES.banyansoftware).run(options)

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
