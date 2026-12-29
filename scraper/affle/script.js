import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { mapJobsWithInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createDarwinboxScraper } from '../darwinbox/script.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

export const SOURCE = 'affle'
export const COMPANY_NAME = 'Affle'
export const COMPANY = COMPANY_NAME
export const COMPANY_ID = 'main'
export const VERIFIED_ON = '2026-07-19'
export const OFFICIAL_SITE_URL = 'https://affle.com/'
export const CAREERS_PAGE_URL = 'https://affle.com/career'
export const DARWINBOX_ORIGIN = 'https://affle.darwinbox.in'
export const OFFICIAL_CAREERS_HANDOFF_URL = `${DARWINBOX_ORIGIN}/ms/candidate/careers`
export const PUBLIC_ALL_JOBS_URL = `${DARWINBOX_ORIGIN}/ms/candidatev2/${COMPANY_ID}/careers/allJobs`

const normalizeComparableUrl = (value) => {
  try {
    const url = new URL(String(value ?? ''))
    url.hash = ''
    return url.toString().replace(/\/+$/g, '')
  } catch {
    return String(value ?? '').replace(/\/+$/g, '')
  }
}

const sameUrl = (left, right) => normalizeComparableUrl(left) === normalizeComparableUrl(right)

export const extractDarwinboxHandoffUrl = (html = '') => {
  const doc = readNativeDocument(String(html ?? ''))
  const [link] = doc.nodes(node => node.tag === 'a'
    && /darwinbox\.in/i.test(node.attrs.href ?? '')
    && /openings|careers|jobs/i.test(doc.text(node)))
  if (!link) return null

  try {
    return new URL(link.attrs.href, CAREERS_PAGE_URL).toString().replace(/\/+$/g, '')
  } catch {
    return null
  }
}

const hasOfficialCareersPageSignal = (html = '') => {
  const page = String(html ?? '')
  const { titles } = activeHead(page)
  if (titles.length !== 1) return false

  const doc = readNativeDocument(page)
  const [body] = doc.nodes(node => node.tag === 'body')
  const text = body ? doc.text(body) : ''
  const hasPublisherCopy = text.includes('Why Affle')
    && text.includes("At Affle, we're on a mission")
    && /Check Our Current Openings/i.test(text)
  if (!hasPublisherCopy) return false
  if (/^Affle Career$/i.test(titles[0])) return true

  // The publisher now uses a generic title with the exact corporate canonical.
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return titles[0] === 'Career'
    && canonical.length === 1
    && canonical[0].attrs.href === CAREERS_PAGE_URL
}

export const hasOfficialCareersHandoffSignal = (html = '') => {
  const page = String(html ?? '')

  return hasOfficialCareersPageSignal(page)
    && sameUrl(extractDarwinboxHandoffUrl(page), OFFICIAL_CAREERS_HANDOFF_URL)
}

const defaultFetchText = (url, { signal } = {}) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE,
  timeoutMs: 15000,
  signal,
})

const createConfiguredDarwinboxScraper = () => createDarwinboxScraper({
  companyName: COMPANY_NAME,
  source: SOURCE,
  companyId: COMPANY_ID,
  origin: DARWINBOX_ORIGIN,
})

export const createAffleScraper = ({
  now = () => new Date().toISOString(),
  darwinboxScraper = createConfiguredDarwinboxScraper(),
} = {}) => ({
  ...darwinboxScraper,
  async run({
    fetchText = defaultFetchText,
    ...darwinboxOptions
  } = {}) {
    const { signal } = darwinboxOptions
    signal?.throwIfAborted()
    const careersHtml = await fetchText(CAREERS_PAGE_URL, { signal })
    signal?.throwIfAborted()

    if (!hasOfficialCareersPageSignal(careersHtml)) {
      throw new Error('The verified Affle careers page changed materially')
    }

    if (!sameUrl(extractDarwinboxHandoffUrl(careersHtml), OFFICIAL_CAREERS_HANDOFF_URL)) {
      throw new Error('The verified Affle Darwinbox handoff changed materially')
    }

    const jobs = await darwinboxScraper.run(darwinboxOptions)
    const scrapedAt = now()

    return mapJobsWithInventoryEvidence(jobs, (job) => ({
      ...job,
      scrapedAt,
    }))
  },
})

export const run = async (options = {}) => createAffleScraper().run(options)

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
