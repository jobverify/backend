import path from 'node:path'
import { fileURLToPath } from 'node:url'

import PROGRESS_SOFTWARE_CATALOG from './catalog.js'
import { parseNativeListing, parseNativeDetail, readPage, urlKey } from './native.js'
import { composeAbortSignals } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readProgressPublicPage } from './currentPublicRead20261129.js'
export { parseNativeListing, parseNativeDetail }

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = PROGRESS_SOFTWARE_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY_NAME = PROVIDER_METADATA.companyName
export const CAREERS_HOME_URL = PROVIDER_METADATA.homepageUrl
export const OPEN_POSITIONS_URL = PROVIDER_METADATA.companyCareerPage
export const JOB_PAGE_PREFIX = PROVIDER_METADATA.jobPagePrefix

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#038;|&amp;/gi, '&')
    .replace(/&#39;|&apos;|&#x27;|&rsquo;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value) => normalizeWhitespace(
  String(value ?? '').replace(/<[^>]+>/g, ' '),
) || ''

const htmlToLines = (html = '') => String(html ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, '\n')
  .replace(/<style[\s\S]*?<\/style>/gi, '\n')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/(h[1-6]|p|li|div|section|article|a|span|strong|em|ul|ol)[^>]*>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .split('\n')
  .map((line) => normalizeWhitespace(line))
  .filter(Boolean)

const defaultFetchText = readProgressPublicPage

const getLastHeadingBefore = (html = '', index = 0) => {
  const precedingHtml = String(html ?? '').slice(0, index)
  const headings = [...precedingHtml.matchAll(/<h6[^>]*>([\s\S]*?)<\/h6>/gi)]
  const lastHeading = headings[headings.length - 1]
  return stripTags(lastHeading?.[1] || '')
}

const extractFirstMatch = (html = '', regex) => stripTags(String(html ?? '').match(regex)?.[1] || '')

const extractLabeledValue = (html = '', label) => {
  const escapedLabel = String(label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = String(html ?? '').match(
    new RegExp(`<h[1-6][^>]*>\\s*${escapedLabel}\\s*<\\/h[1-6]>\\s*<p[^>]*>([\\s\\S]*?)<\\/p>`, 'i'),
  )

  return stripTags(match?.[1] || '')
}

const normalizeRemoteStatus = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null
  if (/^in office$/i.test(normalized)) return 'On-site'
  if (/^remote$/i.test(normalized)) return 'Remote'
  if (/^hybrid$/i.test(normalized)) return 'Hybrid'
  return normalized
}

const parseLocation = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) {
    return {
      location: null,
      city: null,
      country: 'India',
    }
  }

  if (/^india$/i.test(normalized)) {
    return {
      location: 'India',
      city: null,
      country: 'India',
    }
  }

  const parts = normalized.split(',').map((part) => normalizeWhitespace(part)).filter(Boolean)
  const country = parts[parts.length - 1] || 'India'
  const city = parts.length >= 2 ? parts[parts.length - 2] : null

  return {
    location: normalized,
    city,
    country,
  }
}

const extractJobSummary = (html = '') => {
  const lines = htmlToLines(html)
  const summaryIndex = lines.findIndex((line) => /^Job Summary$/i.test(line))
  if (summaryIndex < 0) return null

  const summaryLines = lines.slice(summaryIndex)
  return summaryLines.length > 0 ? summaryLines.join('\n') : null
}

const extractJobIdFromUrl = (url = '') => String(url ?? '').match(/-([a-z0-9]+)$/i)?.[1] || null

const isOfficialJobUrl = (value) => {
  try {
    const url = new URL(value)
    const prefix = new URL(JOB_PAGE_PREFIX)
    return url.protocol === 'https:'
      && url.hostname === prefix.hostname
      && url.port === ''
      && url.username === ''
      && url.password === ''
      && url.search === ''
      && url.hash === ''
      && url.pathname.startsWith(prefix.pathname)
  } catch {
    return false
  }
}

export const hasOfficialCareersHomeSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const lines = htmlToLines(rawHtml)
  const text = lines.join(' ')

  const hasVerifiedTitle = /<title>\s*Explore Job Opportunities - Progress Careers\s*<\/title>/i.test(rawHtml)
  const hasLegacyShell = text.includes('Build a Career at Progress')
    && text.includes('People power Progress! Be part of a team where you can learn, grow and thrive.')
    && text.includes('View Open Positions')
    && text.includes('See Open Positions @ India')
    && /https:\/\/www\.progress\.com\/company\/careers\/open-positions/i.test(rawHtml)
  const hasCurrentShell = text.includes('Build a Career at Progress')
    && text.includes('People power Progress! Be part of a team where you can learn, grow and thrive.')
    && text.includes('View Open Positions')
    && text.includes('Who we are')
    && /href=["']\/company\/careers\/open-positions["']/i.test(rawHtml)

  return hasVerifiedTitle && (hasLegacyShell || hasCurrentShell)
}

export const extractOpenPositionUrls = (html = '') => {
  const page = String(html ?? '')
  const urls = new Set()

  for (const block of page.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const rawJson = block[1]
    if (!rawJson) continue

    try {
      const payload = JSON.parse(rawJson)
      const entries = Array.isArray(payload?.itemListElement)
        ? payload.itemListElement
        : (Array.isArray(payload) ? payload : [])

      for (const entry of entries) {
        const url = normalizeWhitespace(entry?.url)
        if (isOfficialJobUrl(url)) {
          urls.add(url)
        }
      }
    } catch {
      for (const match of rawJson.matchAll(/"url"\s*:\s*"(https:\/\/www\.progress\.com\/company\/careers\/open-positions\/[^"]+)"/gi)) {
        const url = normalizeWhitespace(match[1])
        if (isOfficialJobUrl(url)) urls.add(url)
      }
    }
  }

  return [...urls]
}

export const hasOpenPositionsSignal = (html = '') => {
  const lines = htmlToLines(html)
  const text = lines.join(' ')

  return text.includes('Search Open Positions')
    && /\bIndia\s*\(\d+\)/i.test(text)
    && (extractIndiaJobCards(html).length > 0 || extractOpenPositionUrls(html).length > 0)
}

export const extractIndiaJobCards = (html = '') => {
  const rawHtml = String(html ?? '')
  const matches = rawHtml.matchAll(
    /<a[^>]+href=["'](https:\/\/www\.progress\.com\/company\/careers\/open-positions\/[^"'#?\s<]+)["'][^>]*>([\s\S]*?)<\/a>\s*<p[^>]*>([\s\S]*?)<\/p>/gi,
  )
  const seenUrls = new Set()
  const cards = []

  for (const match of matches) {
    const detailUrl = normalizeWhitespace(match[1])
    const title = stripTags(match[2])
    const listingLocation = stripTags(match[3])
    const department = getLastHeadingBefore(rawHtml, match.index ?? 0)

    if (!detailUrl || seenUrls.has(detailUrl)) continue
    if (!title || !department || !listingLocation) continue
    if (!/\bIndia\b/i.test(listingLocation)) continue

    seenUrls.add(detailUrl)
    cards.push({
      title,
      department,
      listingLocation,
      detailUrl,
    })
  }

  return cards
}

export const extractJobFromDetailPage = (html = '', listingCard = {}) => {
  const detailHtml = String(html ?? '')
  const title = extractFirstMatch(detailHtml, /<h1[^>]*>([\s\S]*?)<\/h1>/i)
  const department = extractLabeledValue(detailHtml, 'Job Category') || normalizeWhitespace(listingCard?.department)
  const locationText = extractLabeledValue(detailHtml, 'Location')
    || normalizeWhitespace(listingCard?.listingLocation)
  const sourceUrl = normalizeWhitespace(listingCard?.detailUrl)
  const jobId = extractJobIdFromUrl(sourceUrl)
  const jobDescription = extractJobSummary(detailHtml)
  const remoteStatus = normalizeRemoteStatus(extractLabeledValue(detailHtml, 'Remote Type'))

  if (!title || !department || !locationText || !isOfficialJobUrl(sourceUrl) || !jobId || !jobDescription) {
    throw new Error(`The verified Progress Software job detail page changed materially: ${sourceUrl || 'unknown-url'}`)
  }

  const locationBits = parseLocation(locationText)

  return {
    title,
    company: COMPANY_NAME,
    department,
    location: locationBits.location,
    city: locationBits.city,
    country: locationBits.country,
    jobId,
    requisitionId: jobId,
    sourceUrl,
    applyUrl: sourceUrl,
    employmentType: null,
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: null,
    closingDate: null,
    jobDescription,
    remoteStatus,
  }
}

export const createProgressSoftwareScraper = () => ({
  async run({ fetchText = defaultFetchText, signal, timeoutMs = 120000, now = () => new Date().toISOString(), onAudit } = {}) {
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 300000) throw new Error('Progress Software invalid request budget')
    if (onAudit !== undefined && typeof onAudit !== 'function') throw new TypeError('Progress Software invalid audit callback')
    signal?.throwIfAborted()
    const deadline = new AbortController(), combined = composeAbortSignals(signal, deadline.signal)
    const timer = setTimeout(() => deadline.abort(new Error('Progress Software source timed out')), timeoutMs)
    let onAbort
    const aborted = new Promise((_, reject) => { onAbort = () => reject(combined.reason); combined.addEventListener('abort', onAbort, { once: true }) })
    try {
      const collect = async () => {
        let pagesFetched = 0
        const documents = []
        const request = async url => {
          combined.throwIfAborted()
          const html = await fetchText(url, { signal: combined })
          combined.throwIfAborted()
          readPage(html)
          pagesFetched++
          documents.push({ url, html })
          return html
        }
        const home = await request(CAREERS_HOME_URL)
        if (!hasOfficialCareersHomeSignal(home)) throw new Error('Progress Software official careers handoff changed')
        const homeDoc = readPage(home), openings = homeDoc.nodes(node => node.tag === 'a' && homeDoc.text(node) === 'View Open Positions')
        if (!openings.length || !openings.every(link => {
          try { return urlKey(new URL(link.attrs.href, CAREERS_HOME_URL).href) === urlKey(OPEN_POSITIONS_URL) } catch { return false }
        })) throw new Error('Progress Software active openings handoff changed')
        const inventory = parseNativeListing(await request(OPEN_POSITIONS_URL)), records = [], individualDetailHolds = []
        for (let index = 0; index < inventory.records.length; index += 4) {
          const batch = await Promise.allSettled(inventory.records.slice(index, index + 4).map(async row => {
            // Acquisition stays outside this catch: denial, transport failures,
            // cancellation and malformed document envelopes remain terminal.
            const html = await request(row.detailUrl)
            try {
              const job = parseNativeDetail(html, row)
              return { record: { ...job, requisitionId: null, sourceNativePostingId: job.jobId } }
            } catch (error) {
              if (!(error instanceof Error) || !error.message.startsWith('Progress Software native inventory: ')) throw error
              // A verified native row may have an individually contradictory or
              // incomplete detail. Keep its exact evidence without assigning a
              // verified country or discarding independently complete siblings.
              return { hold: { source: SOURCE, recordKind: 'native-detail-contract-hold',
                title: row.title, jobId: row.jobId, nativeListingId: row.nativeId, sourceUrl: row.detailUrl,
                country: null, nativeListingCountry: row.country, sourceCountryVerified: false,
                sourceDetailComplete: false, sourceListingComplete: false, sourceScopeComplete: false,
                lifecycleCleanupAllowed: false, reason: error.message,
                nativeListing: structuredClone(row), nativeDetailHTML: html } }
            }
          }))
          for (const result of batch) {
            if (result.status === 'rejected') throw result.reason
            if (result.value.hold) individualDetailHolds.push(result.value.hold)
            else records.push(result.value.record)
          }
        }
        combined.throwIfAborted()
        const jobs = records.filter(job => job.country === 'India'), checkedAt = now()
        const heldIndiaRows = individualDetailHolds.filter(hold => hold.nativeListingCountry === 'India').length
        if (jobs.length + heldIndiaRows !== inventory.indiaCount || records.length + individualDetailHolds.length !== inventory.records.length)
          throw new Error('Progress Software native India facet/detail counts disagree')
        if (!Number.isFinite(Date.parse(checkedAt))) throw new Error('Progress Software invalid check time')
        const observed = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: inventory.records.length,
          observedVacancyCount: inventory.records.length, sourceScopeComplete: false,
          companyGlobalTotal: null, companyIndiaTotal: null }
        const audit = { ...observed, records, individualDetailHolds, documents, closingReconciled: false,
          originalMetadataReaderUsed: fetchText === defaultFetchText, lifecycleCleanupAllowed: false,
          browserRenderingQualified: false, applicationQualified: false }
        await onAudit?.(structuredClone(audit))
        combined.throwIfAborted()
        const result = jobs.map(job => ({ ...job, scrapedAt: checkedAt, companyCareerPage: OPEN_POSITIONS_URL,
          atsPlatform: 'official-company-careers', sourceListingComplete: false, sourceScopeComplete: false,
          lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null }))
        attachSourceObservationEvidence(result, observed)
        Object.defineProperty(result, 'nativeCollectionEvidence', { value: structuredClone(audit), configurable: true })
        return attachInventoryEvidence(result, {
          status: 'coverage-gap', surface: OPEN_POSITIONS_URL, firstParty: true,
          listingComplete: false, pagesFetched, reportedTotal: null, indiaFacetCount: null,
          lifecycleCleanupAllowed: false, verifiedAt: checkedAt,
          reason: 'native-ssr-cards-itemlist-country-facets-and-full-details;single-pass-observations;closing-and-company-scope-unqualified',
        })
      }
      return await Promise.race([collect(), aborted])
    } finally { clearTimeout(timer); combined.removeEventListener('abort', onAbort) }
  },
})

export const run = async (options = {}) => createProgressSoftwareScraper(options).run(options)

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
