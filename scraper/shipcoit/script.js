import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { SHIPCO_IT_CATALOG as PROVIDER_METADATA } from './catalog.js'
import { runShipcoItBoard } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = PROVIDER_METADATA.source
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage

export const createShipcoItScraper = () => ({ run: runShipcoItBoard })
export const run = runShipcoItBoard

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
