import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPairedEmployerGreenhouseScraper } from '../../scraper-support/utils/pairedEmployerGreenhouseInventory20261127.js'
import { NATIVE_GREENHOUSE_PROFILES } from '../../scraper-support/native-sources/declaredGreenhouse/nativeCareers.js'
import { createCountryScopedGreenhouseScraper } from '../../scraper-support/native-sources/declaredGreenhouse/configuredBoardScope.js'
import { resolveKeeperWorksites } from './currentWorksites.js'

export const SOURCE = "keepersecurity"
export const COMPANY = "Keeper Security"
export const CAREERS_URL = "https://www.keepersecurity.com/jobs.html"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = '2026-12-29'
export const VERIFIED_SURFACE_SUMMARY = 'Each run verifies the corporate board handoff, reconciles opening and closing Greenhouse postings, and checks the worksite countries for the configured board.'
export const PROVIDER_METADATA = { source: SOURCE, companyName: COMPANY, nativeEmployerName: 'Keeper Security',
  atsPlatform: 'greenhouse', boardToken: 'keepersecurity', companyCareerPage: CAREERS_URL,
  runtimeInventoryVerification: { mode: 'board-handoff', boardUrl: 'https://job-boards.greenhouse.io/keepersecurity' } }
export const run = (options = {}) => {
  if (options.fetchPage || options.fetchJson || options.fetchText) return createPairedEmployerGreenhouseScraper(PROVIDER_METADATA).run(options)
  return createCountryScopedGreenhouseScraper(NATIVE_GREENHOUSE_PROFILES.keepersecurity, {}, { resolveUnmapped: resolveKeeperWorksites }).run(options)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
