import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPublishingGapAtsScraper } from '../../scraper-support/utils/publishingGapAts.js'
import { createCountryScopedGreenhouseScraper } from '../../scraper-support/native-sources/declaredGreenhouse/configuredBoardScope.js'
import { NATIVE_GREENHOUSE_PROFILES } from '../../scraper-support/native-sources/declaredGreenhouse/nativeCareers.js'
import { isWorkatoAdministrativeOfficeAncestor, resolveWorkatoWorksites } from './currentWorksites.js'

export const PROVIDER_METADATA = {
  "source": "workato",
  "companyName": "Workato",
  "atsPlatform": "greenhouse",
  "boardToken": "workato",
  "companyCareerPage": "https://www.workato.com/careers"
}
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const run = (options = {}) => {
  if (options.fetchPage || options.fetchJson || options.fetchText) return createPublishingGapAtsScraper(PROVIDER_METADATA).run(options)
  const profile = { ...NATIVE_GREENHOUSE_PROFILES.workato, isAdministrativeOfficeAncestor: isWorkatoAdministrativeOfficeAncestor }
  return createCountryScopedGreenhouseScraper(profile, {}, { resolveWorksites: resolveWorkatoWorksites }).run(options)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) {
    saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
