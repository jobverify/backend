import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createOfficialAtsRecoveryScraper } from '../../scraper-support/utils/officialAtsRecovery.js'
import { runInstructureBoard } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const provider = {
  "source": "instructure",
  "companyName": "Instructure",
  "companyDomain": "instructure.com",
  "companyCareerPage": "https://www.instructure.com/about/careers",
  "officialHomepageUrl": "https://www.instructure.com/",
  "sourceScopeComplete": false
}

export const SOURCE = provider.source
export const COMPANY = provider.companyName
export const CAREERS_URL = provider.companyCareerPage
export const DISPOSITION = 'runtime-official-ats-recovery'
export const run = (options = {}) => options.fetchPage || options.fetchJson
  ? createOfficialAtsRecoveryScraper(provider).run(options) : runInstructureBoard(provider, options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
