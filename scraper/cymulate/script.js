import { createDeclaredJobFeedScraper, DECLARED_JOB_FEED_PROFILES } from '../../scraper-support/native-sources/declaredJobFeeds/nativeCareers.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import provider from './catalog.js'
import { runCurrentBoard } from './currentBoard.js'
export const SOURCE = provider.source
export const COMPANY = provider.companyName
export const CAREERS_URL = provider.companyCareerPage
export const run = (options = {}) => {
  const profile = DECLARED_JOB_FEED_PROFILES.cymulate
  if (options.fetchPage || options.fetchJson || options.fetchText) return createDeclaredJobFeedScraper(profile).run(options)
  return runCurrentBoard(profile, provider, options)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
