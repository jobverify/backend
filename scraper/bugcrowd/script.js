import path from 'node:path'
import { fileURLToPath } from 'node:url'
import provider from './catalog.js'
import { createPublicAtsCatalogScraper } from '../../scraper-support/providers/index.js'
import { runCurrentBoard } from './currentBoard.js'
export const SOURCE = provider.source
export const COMPANY = provider.companyName
export const CAREERS_URL = provider.companyCareerPage
export const run = (options = {}) => options.fetchJson
  ? createPublicAtsCatalogScraper(provider).run(options)
  : runCurrentBoard(provider, options)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
