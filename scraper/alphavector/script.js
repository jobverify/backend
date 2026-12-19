import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ALPHAVECTOR_CATALOG } from './catalog.js'
import { runCurrentAlphavector } from './currentNative20261206.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const SOURCE = ALPHAVECTOR_CATALOG.source
export const COMPANY = ALPHAVECTOR_CATALOG.companyName
export const HOMEPAGE_URL = 'https://www.outdoors91.com/'
export const CAREERS_URL = 'https://www.outdoors91.com/career'
export const VERIFIED_ON = ALPHAVECTOR_CATALOG.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = ALPHAVECTOR_CATALOG.verifiedSurfaceSummary
export const createAlphavectorScraper = () => ({ run: runCurrentAlphavector })
export const run = options => runCurrentAlphavector(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
