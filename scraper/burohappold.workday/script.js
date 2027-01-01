import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { runNative } from './native.js'
import { runCurrentIndia } from './indiaSearch.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = "burohappold"
export const COMPANY = "Buro Happold"
export const CAREERS_URL = 'https://vacancies.burohappold.com/'
export const DISPOSITION = 'first-party-buro-happold-native-html'

export const run = (options = {}) => options.transport ? runNative(options) : runCurrentIndia(options)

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
