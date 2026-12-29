import path from 'node:path'
import { fileURLToPath } from 'node:url'

import SMART_DRIVE_SYSTEMS_CATALOG from './catalog.js'
import { readCurrentSmartDrive } from './currentPublisher.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = SMART_DRIVE_SYSTEMS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_PAGE_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const matchesExpectedUrl = (value, expected) => {
  try {
    const actualUrl = new URL(value)
    const expectedUrl = new URL(expected)
    return actualUrl.hostname.toLowerCase() === expectedUrl.hostname.toLowerCase()
      && actualUrl.pathname.replace(/\/+$/, '/') === expectedUrl.pathname.replace(/\/+$/, '/')
  } catch {
    return false
  }
}

export const hasOfficialCareersSignal = (html = '') => {
  const normalized = normalizeWhitespace(html)
  return normalized.includes('CAREERS AT SMARTDRIVE')
    && normalized.includes('VIEW ALL OPEN POSITIONS')
    && normalized.includes('SmartDrive.net accessible')
}

export const pageExposesTrustworthyPublicJobs = (html = '') =>
  /href=["'][^"']*(?:\/careers\/[^"']+|smartrecruiters|greenhouse|lever\.co)[^"']*["']/i.test(String(html ?? ''))

export const createSmartDriveSystemsScraper = () => ({
  async run({ fetchPage, fetchImpl, signal } = {}) {
    if (fetchPage === undefined) return readCurrentSmartDrive({ fetchImpl, signal, hasOfficialCareersSignal, pageExposesTrustworthyPublicJobs })

    const careersPage = await fetchPage(CAREERS_PAGE_URL)

    if (
      Number(careersPage?.status) !== 200
      || !matchesExpectedUrl(careersPage?.url, CAREERS_PAGE_URL)
      || !hasOfficialCareersSignal(careersPage?.html)
    ) {
      throw new Error('The verified Smart Drive Systems careers shell changed materially')
    }

    if (pageExposesTrustworthyPublicJobs(careersPage?.html)) {
      throw new Error('The verified Smart Drive Systems public jobs surface changed materially')
    }

    return []
  },
})

export const run = async (options = {}) => createSmartDriveSystemsScraper().run(options)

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
