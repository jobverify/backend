import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { CAREERS_URL, runCurrentWidget } from './currentWidget.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "zimyo"
export const COMPANY = "Zimyo"
export { CAREERS_URL }
export const run = runCurrentWidget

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
