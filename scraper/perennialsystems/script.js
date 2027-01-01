import path from 'node:path'
import { fileURLToPath } from 'node:url'

import PERENNIAL_SYSTEMS_CATALOG from './catalog.js'
import { runCurrentBoard } from './currentBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = PERENNIAL_SYSTEMS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const OPENINGS_URL = PROVIDER_METADATA.officialJobOpeningsPageUrl

const normalizeWhitespace = (value) =>
  String(value ?? '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&(?:amp|#0*38);/gi, '&')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const stripTags = (value) => normalizeWhitespace(String(value ?? '').replace(/<[^>]+>/g, ' '))

export const hasOfficialCareersSignal = (html = '') => {
  const page = String(html ?? '')
  const text = stripTags(page)
  return text.includes('Grow, innovate & shape your future with us.')
    && /job-openings/i.test(page)
}

export const hasComingSoonOpeningsSignal = (html = '') => {
  const text = stripTags(html)
  return /Coming/i.test(text) && /Soon/i.test(text)
}

export const run = async ({ fetchText, ...options } = {}) => {
  if (!fetchText) return runCurrentBoard(options)
  const careersHtml = await fetchText(CAREERS_URL)
  if (!hasOfficialCareersSignal(careersHtml)) {
    throw new Error('The verified Perennial Systems careers shell changed materially')
  }

  const openingsHtml = await fetchText(OPENINGS_URL)
  if (!hasComingSoonOpeningsSignal(openingsHtml)) {
    throw new Error('The verified Perennial Systems openings page changed materially')
  }

  return []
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
