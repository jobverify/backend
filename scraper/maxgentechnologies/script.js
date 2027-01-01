import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { MAXGEN_TECHNOLOGIES_CATALOG as PROVIDER_METADATA } from './catalog.js'
import { runCurrentMaxgen } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const hasOfficialCareersSignal = (html = '') => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)

  return /<title>(?:Careers at Maxgen Technologies \| IT Jobs &amp; Internship in Pune Ahmedabad \| Maxgen Technologies|Maxgen Technologies Pvt Ltd)<\/title>/i.test(page)
    && text.includes('Open Job Positions at Maxgen')
    && text.includes('No jobs available.')
}

export const hasPublicJobsSignal = (html = '') =>
  /href=["']https:\/\/www\.maxgentechnologies\.com\/career\/[^"']+["']/i.test(String(html ?? ''))
  || /href=["']\/career\/[^"']+["']/i.test(String(html ?? ''))

export const createMaxgenTechnologiesScraper = () => ({
  async run({
    fetchText,
    ...options
  } = {}) {
    if (!fetchText || options.fetchImpl) return runCurrentMaxgen(PROVIDER_METADATA, options)
    const careersHtml = await fetchText(CAREERS_URL)

    if (!hasOfficialCareersSignal(careersHtml)) {
      throw new Error('Maxgen Technologies verified no-jobs careers shell changed materially')
    }

    if (hasPublicJobsSignal(careersHtml)) {
      throw new Error('Maxgen Technologies verified no-jobs careers shell changed materially')
    }

    return attachInventoryEvidence([], {
      status: 'coverage-gap', surface: CAREERS_URL, firstParty: false, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 1,
      reason: 'The careers HTML alone does not include the active jobs feed.',
    })
  },
})

export const run = async (options = {}) => createMaxgenTechnologiesScraper().run(options)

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
