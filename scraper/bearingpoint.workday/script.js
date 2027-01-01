import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {createFirstPartyHTMLScraper} from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import {CORPORATE,createSourceConfig} from './parser.js'
const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const SOURCE = 'bearingpoint'
export const COMPANY = 'BearingPoint'
export const CAREERS_URL = CORPORATE
export async function run(options = {}) {
  try {
    return await createFirstPartyHTMLScraper(createSourceConfig(options)).run(options)
  } catch (error) {
    const responses = error.nativeEvidence?.retainedResponses
    if (error.code !== 'NATIVE_HTML_INCOMPLETE' || responses?.length !== 1
      || responses[0].url !== CORPORATE || responses[0].status !== 503) throw error
    options.signal?.throwIfAborted()
    return createFirstPartyHTMLScraper(createSourceConfig(options, { nativePrivacyFallback: true })).run(options)
  }
}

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
