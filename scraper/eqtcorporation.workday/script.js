import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createNativeGreenhouseScraper, NATIVE_GREENHOUSE_PROFILES } from '../../scraper-support/native-sources/declaredGreenhouse/nativeCareers.js'
import provider from './catalog.js'
import { runCurrentBoard } from './currentBoard.js'
export const SOURCE = provider.source
export const COMPANY = provider.companyName
export const CAREERS_URL = provider.companyCareerPage
export const run = (options = {}) => options.onAudit || options.countryFilter === 'Global' || options.maxJobs != null
  ? createNativeGreenhouseScraper(NATIVE_GREENHOUSE_PROFILES.eqtcorporation).run(options)
  : runCurrentBoard(provider, options)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
