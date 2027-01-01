import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createDeclaredBambooHrBoard } from '../../scraper-support/utils/declaredBambooHrBoard.js'
import PROVIDER_METADATA from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const DISPOSITION = 'declared-bamboohr-public-board'
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

export const {
  embedURL: BAMBOOHR_EMBED_URL,
  createScraper: createSecuronixIndiaScraper,
} = createDeclaredBambooHrBoard({
  source: SOURCE,
  company: COMPANY,
  tenant: 'securonix',
  employerName: 'Securonix',
  careersURL: CAREERS_URL,
  careersTitle: 'Careers at Securonix | Join a Leader in AI-Driven Cybersecurity',
  countryFilter: 'India',
  readDefaults: { sourceTimeoutMs: 120000, maxRequests: 200 },
})

export const run = async (options = {}) => createSecuronixIndiaScraper().run(options)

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
