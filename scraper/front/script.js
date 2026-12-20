import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createOfficialAtsRecoveryScraper } from '../../scraper-support/utils/officialAtsRecovery.js'
import { runWithCurrentProgrammeZero } from '../../scraper-support/utils/currentProgrammeZeroRecovery.js'
import { runCurrentFrontProgramme } from './currentProgramme.js'
import {beginCurrentDeadline,captureEntryOptions} from './currentRead20261220.js'
import {runCurrentFrontNative} from './currentNative20261220.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const provider = {
  "source": "front",
  "companyName": "Front",
  "companyDomain": "front.com",
  "companyCareerPage": "https://front.com/jobs",
  "sourceScopeComplete": false,
  "officialHomepageUrl": "https://front.com/"
}

export const SOURCE = provider.source
export const COMPANY = provider.companyName
export const CAREERS_URL = provider.companyCareerPage
export const DISPOSITION = 'runtime-official-ats-recovery'
const runHistoricalFront = options => runWithCurrentProgrammeZero(options, {
  source: SOURCE,
  runPrimary: primaryOptions => createOfficialAtsRecoveryScraper(provider).run(primaryOptions),
  runProgramme: runCurrentFrontProgramme,
})

export const run = async (options = {}) => {
  const entry = beginCurrentDeadline(), captured = captureEntryOptions(options, entry)
  if (captured.fetchPage !== undefined || captured.fetchJson !== undefined) {
    const jobs = await runHistoricalFront(captured)
    captured.signal?.throwIfAborted(); return jobs
  }
  return runCurrentFrontNative(captured, entry)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
