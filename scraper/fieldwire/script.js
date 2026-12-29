import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CAREERS_URL, runFieldwire } from './currentCareers.js'

export { CAREERS_URL }
export const LEGACY_ROLE_URL = 'https://www.fieldwire.com/job/8814802002/'

export const PROVIDER_METADATA = {
  "source": "fieldwire",
  "companyName": "Fieldwire",
  "atsPlatform": "greenhouse",
  "boardToken": "fieldwire",
  "companyCareerPage": CAREERS_URL
}
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const run = (options = {}) => runFieldwire(PROVIDER_METADATA, options)

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) {
    saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
