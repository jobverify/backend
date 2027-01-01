import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'envestnet'
export const COMPANY = 'Envestnet'
export const INDIA_SEARCH_URL = 'https://careers.envestnet.com/search/jobs/in/country/india'
export const SEARCH_URL = 'https://careers.envestnet.com/search/jobs'
export const DETAIL_URL_PATTERN = /^https:\/\/careers\.envestnet\.com\/jobs\/(\d+)-[a-z\d-]+\/?$/i
export const VERIFIED_LISTING_TITLE = 'India Careers'
export const VERIFIED_LISTING_SIGNALS = [
  'Job Search Results',
  'Set up job alerts',
]
export const VERIFIED_DETAIL_SIGNAL = 'Description'

const NAVIGATION_TIMEOUT_MS = 45000

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/\u00a0/g, ' ')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const getPageHtml = (page = {}) => String(page.html ?? page.body ?? page.text ?? '')

const getHeader = (page = {}, name) => {
  const normalizedName = String(name ?? '').toLowerCase()
  const headers = page?.headers
  if (!headers) return ''
  if (typeof headers.get === 'function') {
    return String(headers.get(normalizedName) || headers.get(name) || '')
  }
  return String(headers[normalizedName] || headers[name] || '')
}

const splitLines = (value) => String(value ?? '')
  .split(/\r?\n/)
  .map((line) => normalizeWhitespace(line))
  .filter(Boolean)

const uniqueBy = (items, getKey) => {
  const seen = new Set()
  const results = []

  for (const item of items) {
    const key = getKey(item)
    if (!key || seen.has(key)) continue
    seen.add(key)
    results.push(item)
  }

  return results
}

const buildListingPageUrl = (pageNumber = 1) => (
  pageNumber <= 1
    ? INDIA_SEARCH_URL
    : `${INDIA_SEARCH_URL}?page=${pageNumber}`
)

const extractJobIdFromUrl = (value) => normalizeWhitespace(
  String(value ?? '').match(DETAIL_URL_PATTERN)?.[1],
)

const extractCity = (location) => normalizeWhitespace(
  String(location ?? '').split(',')[0],
)

const parseResultRange = (text) => {
  const ranges = [...String(text ?? '').matchAll(/Showing\s+(\d+)\s*[-\u2013\u2014]\s*(\d+)\s+of\s+(\d+)\s+result(?:\(s\)|s\b|\b)/gi)]
    .map(match => match.slice(1).map(Number))
  const [first, last, total] = ranges[0] ?? []
  if (![first, last, total].every(Number.isSafeInteger) || first < 1 || first > last || last > total) return null
  if (ranges.some(range => range[0] !== first || range[1] !== last || range[2] !== total)) return null
  return { first, last, total }
}

const stripTagsToText = (value) => String(value ?? '')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
  .replace(/<(br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, '\n')
  .replace(/<p\b[^>]*>/gi, '\n')
  .replace(/<li\b[^>]*>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')

const buildPageDataFromHtml = (html, url) => {
  const document = readNativeDocument(html)
  const [title] = activeHead(html).titles
  const links = document.nodes(node => node.tag === 'a' && node.attrs.href).flatMap(node => {
    try { return [{ text: document.text(node), href: new URL(node.attrs.href, url).href }] } catch { return [] }
  })
  return { url, title, text: stripTagsToText(html), links }
}

const defaultFetchPage = (url, { signal } = {}) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
    Referer: SEARCH_URL,
  },
  attempts: 1,
  redirect: 'manual',
  includeResponseMetadata: true,
  label: SOURCE,
  timeoutMs: NAVIGATION_TIMEOUT_MS,
  signal,
})

export const hasVerifiedCloudflareChallengeSignal = (page = {}) => {
  const html = getPageHtml(page)
  const text = normalizeWhitespace(html) || ''

  return Number(page.status) === 403
    && /<title>\s*Just a moment\.\.\.\s*<\/title>/i.test(html)
    && /challenges\.cloudflare\.com/i.test(html)
    && text.includes('Enable JavaScript and cookies to continue')
}

export const isVerifiedCloudflareChallengedPage = (page = {}, expectedUrl) => {
  const finalUrl = String(page.url || expectedUrl)

  return finalUrl === expectedUrl
    && /cloudflare/i.test(getHeader(page, 'server'))
    && getHeader(page, 'cf-ray').trim().length > 0
    && getHeader(page, 'cf-mitigated').toLowerCase() === 'challenge'
    && hasVerifiedCloudflareChallengeSignal(page)
}

const createFetchPageFromText = (fetchText) => async (url, options) => ({
  status: 200,
  url,
  headers: {},
  html: await fetchText(url, options),
})

export const hasVerifiedIndiaListingSurface = (pageData) => {
  const title = normalizeWhitespace(pageData?.title)
  const text = String(pageData?.text ?? '')
  const jobLinks = extractListingJobLinks(pageData)

  return title === VERIFIED_LISTING_TITLE
    && VERIFIED_LISTING_SIGNALS.every((signal) => text.includes(signal))
    && Boolean(parseResultRange(text))
    && jobLinks.length > 0
}

export const extractListingJobLinks = (pageData) => uniqueBy(
  (Array.isArray(pageData?.links) ? pageData.links : [])
    .map((link) => ({
      title: normalizeWhitespace(link?.text),
      url: normalizeWhitespace(link?.href),
    }))
    .filter((link) => link.title && DETAIL_URL_PATTERN.test(link.url || '')),
  (link) => link.url,
)

export const hasVerifiedDetailSurface = (pageData) => {
  const title = normalizeWhitespace(pageData?.title)
  const text = String(pageData?.text ?? '')

  return Boolean(title)
    && title.includes(' in ')
    && text.includes(VERIFIED_DETAIL_SIGNAL)
    && text.includes('Apply Now')
}

const extractSectionText = ({ lines, startLabel, endLabels = [] }) => {
  const startIndex = lines.findIndex((line) => line === startLabel)
  if (startIndex < 0) return null

  const collected = []
  for (let index = startIndex + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (endLabels.includes(line)) break
    collected.push(line)
  }

  return normalizeWhitespace(collected.join(' '))
}

export const extractJobFromDetailPage = (pageData) => {
  if (!hasVerifiedDetailSurface(pageData)) {
    throw new Error('Envestnet job detail page no longer matches the verified public surface')
  }

  const sourceUrl = normalizeWhitespace(pageData?.url)
  const heading = normalizeWhitespace(pageData?.title)
  const title = normalizeWhitespace(heading.slice(0, heading.lastIndexOf(' in ')))
  const lines = splitLines(pageData?.text)
  const location = normalizeWhitespace(
    lines.find((line) => line.startsWith('Location:'))?.replace(/^Location:\s*/i, ''),
  )
  const postingDate = normalizeWhitespace(
    lines.find((line) => line.startsWith('Date Posted:'))?.replace(/^Date Posted:\s*/i, ''),
  )
  const jobId = extractJobIdFromUrl(sourceUrl)
  const description = extractSectionText({
    lines,
    startLabel: 'Description',
    endLabels: [
      'Share:',
      'Apply Now',
      'Save Job',
      'Our Investment in You',
      'Our Commitment to Inclusion & Belonging',
      'Join our Talent Network',
    ],
  })

  if (!title || !location || !jobId) {
    throw new Error('Envestnet job detail page is missing required job fields')
  }

  if (!/(?:^|,\s*)India$/i.test(location)) {
    return null
  }
  const applyLinks = (pageData.links ?? []).filter(link => normalizeWhitespace(link.text) === 'Apply Now')
  if (!applyLinks.some(link => /^javascript:\s*CareerSite\.Apply\.launchApplicantJob\(\s*(\d+)\s*,/i.exec(link.href)?.[1] === jobId)) {
    throw new Error('Envestnet job detail page is missing its matching application link')
  }
  if (!description) throw new Error('Envestnet job detail page is missing its role description')

  return {
    title,
    company: COMPANY,
    department: null,
    location,
    city: extractCity(location),
    country: 'India',
    jobId,
    requisitionId: jobId,
    sourceUrl,
    applyUrl: sourceUrl,
    employmentType: null,
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate,
    closingDate: null,
    jobDescription: description,
    sourceDetailComplete: true,
  }
}

const coverageGap = (message) => Object.assign(new Error(message), {
  failureKind: 'coverage_gap', abortRetries: true,
})

const isAccessDenied = error => classifyScraperError(error).failureKind === 'blocked_or_access_denied'

const readRoster = async (readPage, maxPages) => {
  const roster = new Map()
  let pages = 0, total = null, failure = null
  for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
    try {
      const page = await readPage(buildListingPageUrl(pageNumber))
      const range = parseResultRange(page.text)
      const links = extractListingJobLinks(page)
      if (!hasVerifiedIndiaListingSurface(page)) {
        throw coverageGap('Envestnet India jobs page no longer matches the verified public surface')
      }
      const ids = links.map(link => extractJobIdFromUrl(link.url))
      if (range.first !== roster.size + 1 || range.last - range.first + 1 !== links.length
        || total !== null && range.total !== total || new Set(ids).size !== ids.length
        || ids.some(id => roster.has(id))) {
        throw coverageGap('Envestnet India jobs page does not reconcile with the advertised result range')
      }
      total = range.total
      links.forEach((link, index) => roster.set(ids[index], link))
      pages += 1
      if (range.last === total) break
    } catch (error) {
      failure = error
      break
    }
  }
  return { roster, total, pages, failure, complete: total !== null && roster.size === total && !failure }
}

const sameListingRole = (a, b) => Boolean(b && a.url === b.url && a.title === b.title)

export const createEnvestnetScraper = ({
  maxJobs = null,
} = {}) => ({
  async run({
    maxPages = 5,
    fetchPage,
    fetchText,
    collectPageDataImpl,
    signal,
  } = {}) {
    if (!Number.isSafeInteger(maxPages) || maxPages < 1) throw new TypeError('Invalid Envestnet page limit')
    const effectiveFetchPage = typeof fetchPage === 'function'
      ? fetchPage
      : typeof fetchText === 'function'
        ? createFetchPageFromText(fetchText)
        : defaultFetchPage

    const readPage = async (url) => {
      signal?.throwIfAborted()
      if (collectPageDataImpl) {
        const page = await collectPageDataImpl(url, { signal })
        signal?.throwIfAborted()
        if (page?.url && page.url !== url) throw coverageGap('Envestnet public page URL shifted during collection')
        return page
      }
      const page = await effectiveFetchPage(url, { signal })
      signal?.throwIfAborted()
      if (isVerifiedCloudflareChallengedPage(page, url) || getHeader(page, 'cf-mitigated').toLowerCase() === 'challenge') {
        throw Object.assign(new Error('Envestnet public page returned an access challenge'), {
          httpStatus: page.status, softFailure: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied', abortRetries: true,
        })
      }
      if (page.status !== 200 || page.url !== url) {
        throw Object.assign(coverageGap(`Envestnet public page unavailable (HTTP ${page.status})`), { httpStatus: page.status })
      }
      return buildPageDataFromHtml(getPageHtml(page), url)
    }

    const initial = await readRoster(readPage, maxPages)
    signal?.throwIfAborted()
    if (initial.failure && !initial.pages && !isAccessDenied(initial.failure)) throw initial.failure

    const links = [...initial.roster.values()]
    const selected = Number.isInteger(maxJobs) && maxJobs >= 0 ? links.slice(0, maxJobs) : links
    let failure = initial.failure
    const gaps = new Set()
    if (!initial.complete) gaps.add(initial.failure?.message || 'Envestnet did not reach the advertised end of the India board')
    if (selected.length !== links.length) gaps.add('Envestnet role limit left some postings unverified')
    const jobs = []
    for (const listing of selected) {
      if (failure && isAccessDenied(failure)) break
      try {
        const detail = await readPage(listing.url)
        const job = extractJobFromDetailPage(detail)
        if (!job || job.sourceUrl !== listing.url) throw coverageGap('Envestnet detail did not verify the listed job and its India location')
        jobs.push({ ...job, source: SOURCE, link: job.applyUrl, scrapedAt: new Date().toISOString() })
      } catch (error) {
        signal?.throwIfAborted()
        failure = error
        gaps.add(isAccessDenied(error) ? error.message : 'Envestnet did not verify every posting detail')
      }
    }

    let closing
    if (initial.complete && !(failure && isAccessDenied(failure)) && selected.length === links.length) {
      closing = await readRoster(readPage, maxPages)
      signal?.throwIfAborted()
      if (!closing.complete || closing.total !== initial.total || [...initial.roster].some(([id, link]) =>
        !sameListingRole(link, closing.roster.get(id)))) {
        gaps.add(closing.failure?.message || 'Envestnet India roster changed between reads')
      }
    }
    const complete = gaps.size === 0 && closing?.complete === true
    const current = closing?.complete ? jobs.filter(job =>
      sameListingRole(initial.roster.get(job.jobId), closing.roster.get(job.jobId))) : jobs
    for (const job of current) {
      job.sourceListingComplete = complete
      job.lifecycleCleanupAllowed = false
    }
    return attachInventoryEvidence(current, {
      status: complete ? 'complete-inventory' : 'coverage-gap', surface: INDIA_SEARCH_URL,
      firstParty: initial.pages > 0, listingComplete: complete, lifecycleCleanupAllowed: false,
      pagesFetched: initial.pages + (closing?.pages ?? 0), reportedTotal: initial.total,
      indiaFacetCount: complete ? current.length : null, verifiedAt: new Date().toISOString(),
      reason: complete ? 'Envestnet India listing ranges and role details reconciled across two reads' : [...gaps].join(' | '),
    })
  },
})

export const run = async (options = {}) => createEnvestnetScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  console.log(`Running Envestnet scraper standalone (${isDryRun ? 'dry-run' : 'live'})...`)
  const jobs = await run()
  console.log(`\nTotal India jobs scraped: ${jobs.length}`)

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
    console.log(`Dry run - wrote ${jobs.length} jobs to jobs.json`)
  } else {
    const result = await saveToDB(jobs, SOURCE)
    console.log('DB result:', result)
    process.exit(0)
  }
}
