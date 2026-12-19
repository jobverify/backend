import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { remainingRecruitmentBatchProvider } from '../../scraper-support/utils/remainingRecruitmentBatch20261103.js'
import { createVerifiedRecruitmentScraper } from '../../scraper-support/utils/verifiedRecruitment.js'

export const SOURCE = "mistralai"
export const COMPANY = "Mistral AI"
export const CAREERS_URL = "https://mistral.ai/careers/"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Current extraction is implemented; complete and empty company inventories remain unverified.'
// The current Company menu reaches this official careers page. Its active
// handoff is re-read by the shared reader; no stored Ashby account is trusted.
export const run = options => createVerifiedRecruitmentScraper({
  ...remainingRecruitmentBatchProvider(SOURCE), companyCareerPage: CAREERS_URL,
  requireCorporateIdentityMatch: true,
}).run({ preferIndiaInventory: true, ...options })

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
