import path from 'node:path'
import { fileURLToPath } from 'node:url'

import provider from './provider.js'
import { extractMawaiCareerAreas, readMawaiCareers, retainMawaiCareerAreas } from './currentCareers.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = provider
export const SOURCE = provider.source
export const COMPANY = provider.companyName
export const CAREERS_URL = provider.companyCareerPage

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const hasOfficialCareersSignal = (html = '') => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)

  return /IT Careers \| Join Our Team \| SAP Openings/i.test(page)
    && /Career at Mawai/i.test(text)
    && /Your Gateway to a Rewarding Career in SAP Solutions/i.test(text)
    && /Career Opportunities/i.test(text)
}

export const extractRoleCategories = (html = '') =>
  ['SAP Consultants', 'Project Managers', 'Sales and Business Development Professionals', 'Technical Experts']
    .filter((title) => new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(String(html ?? '')))

const hasPublicOpeningSignal = (html = '') =>
  /Job Code\s*:|View Job|More Details|<a[^>]+href="[^"]*\/jobs\//i.test(String(html ?? ''))

export const createMawaiInfotechScraper = () => ({
  async run({ fetchText, fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
    signal?.throwIfAborted()
    const careersHtml = await (fetchText ? fetchText(CAREERS_URL) : readMawaiCareers(CAREERS_URL, { fetchImpl, signal }))
    signal?.throwIfAborted()
    const scope = { url: CAREERS_URL, source: SOURCE, now }
    if (fetchText && hasOfficialCareersSignal(careersHtml)) {
      const categories = extractRoleCategories(careersHtml)
      if (hasPublicOpeningSignal(careersHtml) || categories.length !== 4) {
        throw new Error('Mawai Infotech generic role categories no longer match the archived careers contract')
      }
      return retainMawaiCareerAreas(categories, scope)
    }
    return retainMawaiCareerAreas(extractMawaiCareerAreas(careersHtml, CAREERS_URL), scope)
  },
})

export const run = async (options = {}) => createMawaiInfotechScraper().run(options)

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
