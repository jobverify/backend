import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { RYSUN_LABS_CATALOG } from './catalog.js'
import { collectCurrentOpenings } from './currentOpenings.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = RYSUN_LABS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OBSERVED_PUBLIC_JOBS_URL = PROVIDER_METADATA.observedPublicJobsUrl

export const createRysunLabsScraper = () => ({ run: collectCurrentOpenings })

export const run = async (options = {}) => createRysunLabsScraper().run(options)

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
