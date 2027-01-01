import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { TANGOE_CATALOG } from './catalog.js'
import { collectTangoeRequisitions } from './nativeAdp.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = TANGOE_CATALOG.source
export const CAREERS_URL = TANGOE_CATALOG.companyCareerPage
export const CAREERS_VENDOR_HOST = TANGOE_CATALOG.careersVendorHost

export const run = collectTangoeRequisitions

export const createTangoeScraper = () => ({ run })

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
