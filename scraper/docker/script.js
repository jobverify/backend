import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createOfficialAtsRecoveryScraper } from '../../scraper-support/utils/officialAtsRecovery.js'
import { runDockerBoard } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const provider = {
  "source": "docker",
  "companyName": "Docker",
  "companyDomain": "docker.com",
  "companyCareerPage": "https://www.docker.com/career-openings/",
  "officialHomepageUrl": "https://www.docker.com/",
  "sourceScopeComplete": false
}

export const SOURCE = provider.source
export const COMPANY = provider.companyName
export const CAREERS_URL = provider.companyCareerPage
export const DISPOSITION = 'runtime-official-ats-recovery'
export const run = (options = {}) => options.fetchPage || options.fetchJson
  ? createOfficialAtsRecoveryScraper(provider).run(options) : runDockerBoard(provider, options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
