import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { IVTL_INFOVIEW_TECHNOLOGIES_CATALOG as PROVIDER_METADATA } from './catalog.js'
import { readIvtlContact } from './currentPublisher.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CONTACT_PAGE_URL = PROVIDER_METADATA.contactPageUrl

const stripTags = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const hasOfficialHomepageSignal = (html = '') => {
  const text = stripTags(html)
  return text.includes('Works Applications (India)')
    && text.includes('Formerly known as Infoview')
    && text.includes('Talk to our experts right away!')
}

export const hasContactOnlySignal = (html = '') => {
  const page = String(html ?? '')
  const text = stripTags(page)
  return text.includes('wai-hr@worksap.co.jp')
    && page.includes('hr-office@ivtlinfoview.co.jp')
}

export const createIvtlInfoviewTechnologiesScraper = () => ({
  async run({ fetchText, fetchImpl = globalThis.fetch, signal, now = () => new Date() } = {}) {
    if (!fetchText) return readIvtlContact({ source: SOURCE, homepage: HOMEPAGE_URL, contactPage: CONTACT_PAGE_URL, fetchImpl, signal, now })

    const html = await fetchText(HOMEPAGE_URL)
    if (!hasOfficialHomepageSignal(html)) {
      throw new Error('IVTL Infoview Technologies homepage no longer matches the verified first-party surface')
    }
    if (!hasContactOnlySignal(html)) {
      throw new Error('IVTL Infoview Technologies homepage no longer matches the verified contact-only handoff state')
    }
    return attachInventoryEvidence([], {
      status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: true, listingComplete: false, pagesFetched: 1,
      reportedTotal: null, indiaFacetCount: null, verifiedAt: now(), lifecycleCleanupAllowed: false,
      reason: 'ivtl-archived-homepage-contact;vacancy-and-company-inventory-unverified',
    })
  },
})

export const run = async (options = {}) => createIvtlInfoviewTechnologiesScraper().run(options)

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
