import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { UNTHINKABLE_SOLUTIONS_CATALOG as PROVIDER_METADATA } from './catalog.js'
import { runCurrentPublisher } from './currentPublisher.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim()

export const hasOfficialUnthinkableCareersSignal = (html = '') => {
  const text = normalizeWhitespace(html)
  return /<title>\s*Career \| Unthinkable Solutions\s*<\/title>/i.test(String(html ?? ''))
    && text.includes('Believe in being Fundamentally different?')
    && text.includes('Come, be a part of team that challenges the status quo.')
    && text.includes('Our Commitment to You')
    && text.includes('Open Vacancies')
    && text.includes('List of available open vacancies for unthinkable')
  }

export const pageExposesStructuredJobListings = (html = '') => {
  const page = String(html ?? '')
  return /job[-_\s]?card/i.test(page)
    || /<a[^>]+href=["'][^"']+\/career\/[^"']+["'][^>]*>\s*(Apply|View|Read|More Details)/i.test(page)
  }

export const createUnthinkableSolutionsScraper = () => ({
  async run(options = {}) {
    if (!options.fetchText) return runCurrentPublisher(options)
    const { fetchText } = options
    const careersHtml = await fetchText(CAREERS_URL)

    if (!hasOfficialUnthinkableCareersSignal(careersHtml)) {
      throw new Error('Unthinkable Solutions careers shell changed; refusing to assume no public listings')
    }

    if (pageExposesStructuredJobListings(careersHtml)) {
      throw new Error('Unthinkable Solutions careers page now exposes structured public listings and needs a dedicated scraper')
    }

    return []
  },
})

export const run = async (options = {}) => createUnthinkableSolutionsScraper().run(options)

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
