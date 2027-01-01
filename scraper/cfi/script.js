import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createDeclaredBambooHrBoard } from '../../scraper-support/utils/declaredBambooHrBoard.js'

export { hasEmptyOpeningsSignal } from '../../scraper-support/utils/declaredBambooHrBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'cfi'
export const COMPANY = 'CFI'
export const CAREERS_URL = 'https://corporatefinanceinstitute.com/about-cfi/careers-at-cfi/'

export const {
  embedURL: BAMBOOHR_EMBED_URL,
  hasOfficialCareersSignal,
  hasBambooHrHandoff,
  createScraper: createCfiScraper,
} = createDeclaredBambooHrBoard({
  source: SOURCE,
  company: COMPANY,
  tenant: 'corporatefinanceinstituteinc',
  employerName: 'Corporate Finance Institute',
  careersURL: CAREERS_URL,
  careersTitle: 'Careers at CFI | Corporate Finance Institute',
})

export const run = async (options = {}) => createCfiScraper().run(options)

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
