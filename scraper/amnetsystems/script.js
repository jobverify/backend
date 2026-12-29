import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { AMNET_SYSTEMS_CATALOG } from './catalog.js'
import { runCurrentAmnet } from './currentPublisher.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = AMNET_SYSTEMS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const LEGACY_CURRENT_OPENINGS_URL = 'https://amnet-systems.com/about/life-at-amnet/current-openings/'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const hasOfficialCareersSignal = (html = '') => {
  const page = String(html ?? '')
  const normalizedPage = normalizeWhitespace(page)

  return /Life at Amnet/i.test(page)
    && /Current Openings/i.test(page)
    && (/careers@amnet\.com/i.test(page) || /Email your resume to/i.test(normalizedPage))
}

export const hasEmailOnlyCurrentOpenings = (html = '') => {
  const normalizedPage = normalizeWhitespace(html)

  return /Email your resume to/i.test(normalizedPage)
    && !/apply now|current roles|job-card|job posting/i.test(normalizedPage)
}

export const hasPublicJobListingSignal = (html = '') => {
  const page = String(html ?? '')

  return /<a[^>]+href="[^"]*(?:\/jobs?\/|greenhouse|lever|ashbyhq|smartrecruiters|workdayjobs|myworkdayjobs|zohorecruit)[^"]*"[^>]*>/i.test(page)
    || /\bapply now\b/i.test(page)
  }

export const isVerifiedMissingLegacyOpeningsRoute = ({ status, html } = {}) =>
  status === 404
  && /Page not found(?:\s*-\s*Amnet)?/i.test(String(html ?? ''))

export const createAmnetSystemsScraper = () => ({
  async run({ fetchPage, fetchImpl, signal, now = () => new Date().toISOString() } = {}) {
    if (!fetchPage || fetchImpl) return runCurrentAmnet({ fetchImpl, signal, now })

    // Existing parsed-page callbacks can replay the original résumé and legacy 404 profile.
    const careersPage = await fetchPage(PROVIDER_METADATA.historicalCareersUrl)
    if (!hasOfficialCareersSignal(careersPage.html) || !hasEmailOnlyCurrentOpenings(careersPage.html)) {
      throw new Error('Amnet Systems careers page no longer matches the verified email-only first-party surface')
    }

    if (hasPublicJobListingSignal(careersPage.html)) {
      throw new Error('Amnet Systems careers page no longer matches the verified email-only first-party surface')
    }

    const legacyPage = await fetchPage(LEGACY_CURRENT_OPENINGS_URL)
    if (!isVerifiedMissingLegacyOpeningsRoute(legacyPage)) {
      throw new Error('Amnet Systems legacy current openings route no longer matches the verified first-party 404 contract')
    }

    return attachInventoryEvidence([], {
      status: 'coverage-gap', surface: PROVIDER_METADATA.historicalCareersUrl, listingComplete: false,
      lifecycleCleanupAllowed: false, verifiedAt: now(), reason: 'amnet-historical-resume-intake-vacancy-inventory-unverified',
    })
  },
})

export const run = async (options = {}) => createAmnetSystemsScraper().run(options)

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
