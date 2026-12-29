import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { runCurrentUstBlueConch } from './currentPublisher.js'
import { provider } from './provider.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = provider.source
export const COMPANY = provider.companyName
export const UST_CAREERS_URL = provider.companyCareerPage
export const BLUECONCH_REFERENCE_URL = provider.blueconchReferenceUrl

const PUBLIC_BLUECONCH_JOBS_PATTERN = /blueconch[\s\S]{0,120}(open positions|current openings|apply now|job openings)/i

export const hasCloudflareBlockedUstSignal = (html) => {
  const page = String(html ?? '')
  return /Attention Required!\s*\|\s*Cloudflare/i.test(page)
    && /Please enable cookies/i.test(page)
    && /Sorry,\s*you have been blocked/i.test(page)
    && /cf-wrapper|cf-error-details/i.test(page)
}

export const pageExposesBlueConchSpecificJobs = (html) => PUBLIC_BLUECONCH_JOBS_PATTERN.test(String(html ?? ''))

export const createUstBlueConchTechnologiesScraper = () => ({
  async run({ fetchText, fetchImpl, signal, now = () => new Date().toISOString() } = {}) {
    if (!fetchText || fetchImpl) return runCurrentUstBlueConch({ fetchImpl, signal, now })

    // Existing explicit text callbacks can replay the historical block profile.
    const referenceHtml = await fetchText(BLUECONCH_REFERENCE_URL)
    const careersHtml = await fetchText(UST_CAREERS_URL)

    if (!hasCloudflareBlockedUstSignal(referenceHtml)) {
      throw new Error('UST BlueConch Technologies first-party reference page no longer matches the verified surface')
    }

    if (!hasCloudflareBlockedUstSignal(careersHtml)) {
      throw new Error('UST BlueConch Technologies parent careers page no longer matches the verified blocked UST surface')
    }

    if (pageExposesBlueConchSpecificJobs(careersHtml)) {
      throw new Error('UST BlueConch Technologies now exposes a BlueConch-specific public jobs surface and needs a structured scraper')
    }

    return attachInventoryEvidence([], {
      status: 'coverage-gap', surface: UST_CAREERS_URL, listingComplete: false,
      lifecycleCleanupAllowed: false, verifiedAt: now(), reason: 'ust-blueconch-historical-access-inventory-unverified',
    })
  },
})

export const run = async (options = {}) => createUstBlueConchTechnologiesScraper().run(options)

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
