import path from 'path'
import { fileURLToPath } from 'url'

import { loadConfig } from '../../scraper-support/utils/loadConfig.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { document } from '../../scraper-support/shared/rmkNativePairHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { runCurrentAttentive } from './currentNativeBoard.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export const CAREER_PAGE_URL = 'https://www.ibeam.ai/careers'

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const decodeHtml = (value) => normalizeWhitespace(value)

const extractTextMatches = (html, pattern) => {
  const matches = []
  for (const match of String(html ?? '').matchAll(pattern)) {
    const value = decodeHtml(match[1])
    if (value) matches.push(value)
  }
  return matches
}

const extractElementInnerHtml = (html, marker) => {
  const source = String(html ?? '')
  const markerIndex = source.indexOf(marker)
  if (markerIndex < 0) return null

  const openTagStart = source.lastIndexOf('<div', markerIndex)
  if (openTagStart < 0) return null

  const openTagEnd = source.indexOf('>', openTagStart)
  if (openTagEnd < 0) return null

  let depth = 1
  let cursor = openTagEnd + 1

  while (cursor < source.length) {
    const nextOpen = source.indexOf('<div', cursor)
    const nextClose = source.indexOf('</div>', cursor)

    if (nextClose < 0) break

    if (nextOpen >= 0 && nextOpen < nextClose) {
      depth += 1
      cursor = source.indexOf('>', nextOpen)
      if (cursor < 0) break
      cursor += 1
      continue
    }

    depth -= 1
    if (depth === 0) {
      return source.slice(openTagEnd + 1, nextClose)
    }

    cursor = nextClose + '</div>'.length
  }

  return null
}

export const buildSearchUrl = () => CAREER_PAGE_URL

export const extractListingCards = (html) => {
  const cards = []
  const seenUrls = new Map()
  const addCard = (card) => {
    if (!card.title || !card.url) return
    const previous = seenUrls.get(card.url)
    if (previous) {
      if (JSON.stringify(previous) !== JSON.stringify(card)) {
        throw new Error('Attentive.ai conflicting listing cards for the same native role')
      }
      return
    }
    seenUrls.set(card.url, card)
    cards.push(card)
  }

  // The current publisher puts each visible vacancy inside its own linked card.
  // Country-filter copies are reconciled against that same role, not counted twice.
  const doc = document(String(html ?? ''))
  for (const node of doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'job-card'))) {
    const url = node.attrs.href || ''
    if (!/^https:\/\/attentiveos\.keka\.com\/careers\/jobdetails\/\d+$/.test(url)) {
      throw new Error('Attentive.ai unreviewed native job-card handoff URL')
    }
    const field = (className) => {
      const values = doc.nodes(child => doc.hasClass(child, className), node)
      if (values.length !== 1) throw new Error('Attentive.ai missing or ambiguous ' + className)
      return normalizeWhitespace(doc.text(values[0]))
    }
    addCard({ title: field('job-card-title'), location: field('job-meta-text'),
      description: field('job-disc'), url })
  }

  const pattern = /<div class="careers-page-jobs-listing-card">[\s\S]*?<p fs-list-field="job-title" class="careers-page-jobs-listing-card-title">([\s\S]*?)<\/p>[\s\S]*?<p fs-list-field="job-type" class="careers-page-jobs-listing-card-type">([\s\S]*?)<\/p>[\s\S]*?<p fs-list-field="job-description" class="careers-page-jobs-listing-card-description">([\s\S]*?)<\/p>[\s\S]*?href="(https:\/\/attentiveos\.keka\.com\/careers\/jobdetails\/\d+)"/gi

  for (const match of String(html ?? '').matchAll(pattern)) {
    const card = {
      title: decodeHtml(match[1]),
      location: decodeHtml(match[2]),
      description: decodeHtml(match[3]),
      url: decodeHtml(match[4]),
    }

    addCard(card)
  }

  return cards
}

export const extractJobDetail = (html) => {
  const source = String(html ?? '')
  const title = decodeHtml((source.match(/<h1[^>]*title="([^"]+)"/i) || [])[1])
    || decodeHtml((source.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1])

  const labelTexts = extractTextMatches(
    source,
    /<span class="kch-btn-label-color">([\s\S]*?)<\/span>/gi,
  )

  const descriptionHtml = extractElementInnerHtml(
    source,
    'job-description-container kch-description-color',
  )
  const doc = document(source)
  const unavailable = !title && !descriptionHtml
    && doc.nodes(node => node.tag === 'p'
      && doc.text(node) === 'The Job posting is not available anymore').length === 1
    && doc.nodes(node => node.tag === 'button' && node.attrs.id === 'all-jobs').length === 1

  return {
    title,
    location: labelTexts[0] || null,
    employmentType: labelTexts[1] || null,
    jobDescription: decodeHtml(descriptionHtml),
    unavailable,
  }
}

const isIndiaLocation = (location) => /\bindia\b/i.test(normalizeWhitespace(location) || '')

const extractCity = (location) => {
  const normalized = normalizeWhitespace(location)
  if (!normalized) return null
  const city = normalized
    .replace(/\s*\(.*?\)\s*/g, '')
    .split(',')[0]
    ?.trim() || null
  return /^(?:remote|india|on[ -]site)$/i.test(city || '') ? null : city
}

const inferRemoteStatus = (location) => /remote/i.test(normalizeWhitespace(location) || '')
  ? 'Remote'
  : 'On-site'

const toJobId = (url) => {
  const match = String(url ?? '').match(/jobdetails\/(\d+)/i)
  return match?.[1] || null
}

export const extractSearchResults = (listingHtml, { detailHtmlByUrl = {} } = {}) =>
  extractListingCards(listingHtml)
    .map((card) => {
      const detail = extractJobDetail(detailHtmlByUrl[card.url] || '')
      if (detail.unavailable) return null
      const location = detail.location || card.location

      if (!isIndiaLocation(location)) return null

      const jobId = toJobId(card.url)
      if (!jobId) return null

      return {
        title: detail.title || card.title,
        company: 'Attentive.ai',
        department: null,
        location,
        city: extractCity(location),
        country: 'India',
        sourceCountryEvidence: {
          kind: detail.location ? 'native-job-detail-location' : 'official-careers-card-location',
          rawLocation: location,
        },
        jobId,
        requisitionId: jobId,
        sourceUrl: card.url,
        applyUrl: card.url,
        employmentType: detail.employmentType,
        experienceRequired: null,
        minimumQualification: null,
        preferredQualification: null,
        requiredSkills: [],
        postingDate: null,
        closingDate: null,
        jobDescription: detail.jobDescription || card.description,
        remoteStatus: inferRemoteStatus(location),
        sourceDetailComplete: Boolean(detail.title && detail.location && detail.jobDescription),
        sourceListingComplete: false,
        sourceScopeComplete: false,
        lifecycleCleanupAllowed: false,
      }
    })
    .filter(Boolean)

const defaultFetchText = (url) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: 'attentiveai',
  timeoutMs: 15000,
})

export const createAttentiveAiScraper = ({
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
} = {}) => ({
  async run(options = {}) {
    if (typeof options.fetchText !== 'function' || typeof options.fetchImpl === 'function') {
      return runCurrentAttentive({ maxJobs, ...options })
    }
    const fetchText = options.fetchText || defaultFetchText
    const listingHtml = await fetchText(buildSearchUrl())
    const cards = extractListingCards(listingHtml)

    const detailHtmlByUrl = {}
    await Promise.all(cards.map(async (card) => {
      detailHtmlByUrl[card.url] = await fetchText(card.url)
    }))

    const jobs = extractSearchResults(listingHtml, { detailHtmlByUrl })
    const selectedJobs = maxJobs ? jobs.slice(0, maxJobs) : jobs

    const result = selectedJobs.map((job) => ({
      ...job,
      source: 'attentiveai',
      link: job.applyUrl || job.sourceUrl,
      scrapedAt: new Date().toISOString(),
    }))
    Object.defineProperty(result, 'nativeCollectionEvidence', { value: {
      source: 'attentiveai', observedListingCount: cards.length,
      unavailableNativeJobIds: cards.filter(card => extractJobDetail(detailHtmlByUrl[card.url]).unavailable)
        .map(card => toJobId(card.url)),
      sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(result, {
      status: 'discovery-only', surface: CAREER_PAGE_URL, firstParty: true,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 1 + cards.length,
      reportedTotal: null, indiaFacetCount: null, verifiedAt: new Date().toISOString(),
      reason: 'Current first-party cards and native detail pages; unavailable native postings excluded. Complete native inventory has not been established.',
    })
  },
})

export const run = async (options) => createAttentiveAiScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  console.log(`Running Attentive.ai scraper standalone (${isDryRun ? 'dry-run' : 'live'})...`)
  const jobs = await run()
  console.log(`\nTotal India jobs scraped: ${jobs.length}`)

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
    console.log(`Dry run - wrote ${jobs.length} jobs to jobs.json`)
  } else {
    const result = await saveToDB(jobs, 'attentiveai')
    console.log('DB result:', result)
    process.exit(0)
  }
}
