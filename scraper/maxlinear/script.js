import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const CAREERS_PAGE_URL = 'https://www.maxlinear.com/company/careers'
export const INTERNATIONAL_JOBS_URL = 'https://careersintl-maxlinear.icims.com/jobs/search?ss=1'
export const SEARCH_PAGE_URL = INTERNATIONAL_JOBS_URL

const COMPANY_NAME = 'MaxLinear'
const SOURCE = 'maxlinear'
const ICIMS_HOST = 'https://careersintl-maxlinear.icims.com'
export const ICIMS_USER_AGENT = 'Mozilla/5.0'
const DEFAULT_HEADERS = {
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'User-Agent': ICIMS_USER_AGENT,
}
const DETAIL_SECTION_STOP_LABELS = [
  'Responsibilities',
  'Qualifications',
  'Company Overview',
  'Options',
  'Apply for this job online',
  'Email this job to a friend',
  'Share',
  'Refer',
]

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#39;|&#x27;|&apos;/gi, '\'')
  .replace(/&#34;|&quot;/gi, '"')
  .replace(/&#8211;|&#x2013;|&ndash;/gi, '-')
  .replace(/&#8212;|&#x2014;|&mdash;/gi, '-')
  .replace(/&amp;/gi, '&')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/&nbsp;|&#160;/gi, ' ')

const normalizeWhitespace = (value) => decodeHtmlEntities(String(value ?? ''))
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim() || null

const stripTags = (value) => normalizeWhitespace(
  String(value ?? '')
    .replace(/<span[^>]*class=["'][^"']*sr-only[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(div|dt|dd|h[1-6]|li|main|p|section|span|ul|ol)>/gi, ' ')
    .replace(/<[^>]+>/g, ' '),
)

const unique = (values) => [...new Set(values.filter(Boolean))]

const escapeRegex = (value) => String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const htmlToLines = (html) => decodeHtmlEntities(String(html ?? ''))
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<\/?(?:article|div|dl|dt|dd|h[1-6]|li|main|ol|p|section|span|ul)[^>]*>/gi, '\n')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .split(/\n+/)
  .map((line) => normalizeWhitespace(line))
  .filter(Boolean)

const toAbsoluteUrl = (value, base = SEARCH_PAGE_URL) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  try {
    return new URL(normalized, base).toString()
  } catch {
    return normalized
  }
}

const normalizeUrl = (value) => {
  try {
    const url = new URL(value)
    url.hash = ''
    return url.toString()
  } catch {
    return normalizeWhitespace(value)
  }
}

const isValidListingsPageUrl = (value) => {
  const normalized = normalizeUrl(value)
  if (!normalized) return false

  try {
    const url = new URL(normalized)
    return url.origin === ICIMS_HOST && !url.username && !url.password
      && /^\/jobs\/search$/i.test(url.pathname)
      && /^\d+$/.test(url.searchParams.get('pr') || '')
  } catch {
    return false
  }
}

const declaredDetailUrl = value => {
  const absolute = toAbsoluteUrl(value, ICIMS_HOST)
  if (!absolute || !URL.canParse(absolute)) return null
  const url = new URL(absolute)
  if (url.origin !== ICIMS_HOST || url.username || url.password || url.hash
    || !/^\/jobs\/\d+\/[^/]+\/job\/?$/i.test(url.pathname)
    || [...url.searchParams].some(([name, value]) => name !== 'in_iframe' || value !== '1')) return null
  return url.href
}

const extractJobPathInfo = (value = '') => {
  const absoluteUrl = toAbsoluteUrl(value)
  if (!absoluteUrl) return { jobId: null, slug: null }

  try {
    const parsed = new URL(absoluteUrl)
    const match = parsed.pathname.match(/\/jobs\/(\d+)\/([^/?#]+)\/job/i)
    if (!match) return { jobId: null, slug: null }

    return {
      jobId: normalizeWhitespace(match[1]),
      slug: normalizeWhitespace(match[2]),
    }
  } catch {
    return { jobId: null, slug: null }
  }
}

const normalizeIndiaLocation = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) {
    return {
      city: null,
      location: null,
    }
  }

  if (/^IND[-,\s]/i.test(normalized)) {
    const parts = normalized.split('-').map((part) => normalizeWhitespace(part)).filter(Boolean)
    const city = parts.at(-1) || null
    return {
      city,
      location: city ? `${city}, India` : null,
    }
  }

  const segments = normalized.split(',').map((part) => normalizeWhitespace(part)).filter(Boolean)
  const city = segments[0] || null
  return {
    city,
    location: city ? `${city}, India` : normalized,
  }
}

const isIndiaLocation = (value) => /^IND[-,\s]/i.test(normalizeWhitespace(value) || '')

const extractField = (html, label) => {
  const escapedLabel = escapeRegex(label)
  const source = String(html ?? '')
  const definitionMatch = source.match(new RegExp(
    `<dt[^>]*>\\s*(?:<[^>]+>)*\\s*${escapedLabel}\\s*(?:<[^>]+>)*\\s*<\\/dt>\\s*<dd[^>]*>([\\s\\S]*?)<\\/dd>`,
    'i',
  ))
  if (definitionMatch) return stripTags(definitionMatch[1])

  const srOnlyMatch = source.match(new RegExp(
    `<span[^>]*class=["'][^"']*sr-only[^"']*["'][^>]*>\\s*${escapedLabel}\\s*<\\/span>[\\s\\S]*?<span[^>]*>([\\s\\S]*?)<\\/span>`,
    'i',
  ))
  return stripTags(srOnlyMatch?.[1])
}

const extractSectionLines = (lines, label, stopLabels = []) => {
  const startIndex = lines.findIndex((line) => new RegExp(`^${escapeRegex(label)}$`, 'i').test(line))
  if (startIndex === -1) return []

  const collected = []
  for (let index = startIndex + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (stopLabels.some((stopLabel) => new RegExp(`^${escapeRegex(stopLabel)}$`, 'i').test(line))) {
      break
    }
    collected.push(line)
  }

  return collected
}

const extractDescriptionFields = (lines) => {
  const responsibilities = extractSectionLines(lines, 'Responsibilities', DETAIL_SECTION_STOP_LABELS)
  const qualifications = extractSectionLines(lines, 'Qualifications', DETAIL_SECTION_STOP_LABELS)
  const companyOverview = extractSectionLines(lines, 'Company Overview', DETAIL_SECTION_STOP_LABELS)

  return {
    jobDescription: normalizeWhitespace([
      responsibilities.join(' '),
      qualifications.join(' '),
      companyOverview.join(' '),
    ].filter(Boolean).join(' ')),
    requiredSkills: unique(qualifications),
  }
}

const defaultFetchText = async (url, { fetchImpl, signal }) => {
  let response
  try {
    response = await fetchTextWithRetry(url, {
      fetchImpl, signal, headers: DEFAULT_HEADERS, label: SOURCE, timeoutMs: 15000, attempts: 1,
      method: 'GET', credentials: 'omit', redirect: 'manual', includeResponseMetadata: true,
    })
  } catch (error) {
    signal?.throwIfAborted()
    const classification = classifyScraperError(error)
    if (classification.failureKind === 'blocked_or_access_denied') {
      throw Object.assign(new Error(error.message, { cause: error }), {
        ...classification, status: error.status, abortRetries: true, lifecycleCleanupAllowed: false,
      })
    }
    throw error
  }
  if (response.status !== 200 || response.url !== url) {
    throw Object.assign(new Error('MaxLinear exact public response changed at ' + url), {
      status: response.status, abortRetries: true,
    })
  }
  return response.html
}

export const buildSearchUrl = (pageIndex = 0) => (
  pageIndex > 0
    ? `${ICIMS_HOST}/jobs/search?pr=${pageIndex}`
    : SEARCH_PAGE_URL
)

export const buildDetailUrl = ({ jobId, slug }) => (
  jobId && slug ? `${ICIMS_HOST}/jobs/${jobId}/${slug}/job` : null
)

export const buildDetailFetchUrl = ({ jobId, slug }) => {
  return buildDetailUrl({ jobId, slug })
}

const readInternationalLink = document => {
  const links = document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string'
    && /^(?:Browse all|Search) International Jobs$/i.test(document.text(node) || node.attrs['aria-label'] || ''))
  const urls = unique(links.map(node => toAbsoluteUrl(node.attrs.href, CAREERS_PAGE_URL)))
  return urls.length === 1 ? urls[0] : null
}

const readPublisher = html => {
  const source = String(html ?? '')
  const { titles } = activeHead(source)
  const document = readVisibleNativeDocument(source)
  const official = titles.length === 1 && /^Careers\s*-\s*MaxLinear$/i.test(titles[0])
    && document.nodes(node => /^h[1-6]$/.test(node.tag)).some(node => /^Find Your Future with MaxLinear$/i.test(document.text(node)))
  return { official, boardUrl: readInternationalLink(document) }
}

export const hasOfficialCareersPageSignal = (html = '') => {
  const publisher = readPublisher(html)
  return publisher.official && publisher.boardUrl === INTERNATIONAL_JOBS_URL
}

export const extractInternationalJobsUrl = (html = '') => readInternationalLink(readVisibleNativeDocument(String(html ?? '')))

const readPublishedJobCards = html => {
  const document = readNativeDocument(html)
  const sliders = document.nodes(node => document.hasClass(node, 'jobs-slider'))
  if (sliders.length !== 1) return []
  return document.nodes(node => document.hasClass(node, 'card'), sliders[0]).flatMap(card => {
    const headings = document.nodes(node => node.tag === 'h5' && document.hasClass(node, 'title'), card)
    const locations = document.nodes(node => document.hasClass(node, 'location'), card)
    const links = document.nodes(node => node.tag === 'a' && document.text(node) === 'View Listing', card)
    if (headings.length !== 1 || locations.length !== 1 || links.length !== 1) return []
    const title = document.text(headings[0]), location = document.text(locations[0])
    const sourceUrl = declaredDetailUrl(links[0].attrs.href)
    return title && location && sourceUrl ? [{ title, location, sourceUrl, india: isIndiaLocation(location) }] : []
  })
}

export const hasOfficialJobsPageSignal = (html = '') => {
  const source = String(html ?? '')
  return /\bJob Listings at MaxLinear\b/i.test(source)
    && /\biCIMS_JobCardItem\b/i.test(source)
    && /careersintl-maxlinear\.icims\.com\/jobs\/\d+\//i.test(source)
}

export const extractJobCards = (html = '') => {
  const source = String(html ?? '')
  const cardPattern = /<li[^>]*class=["'][^"']*iCIMS_JobCardItem[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi

  return [...source.matchAll(cardPattern)]
    .map((match) => {
      const cardHtml = match[1]
      const locationValue = extractField(cardHtml, 'Location : Location')
      if (!isIndiaLocation(locationValue)) return null

      const linkMatch = cardHtml.match(/<a[^>]+href=["']([^"']*\/jobs\/\d+\/[^"'?#\s<>]+\/job(?:\?[^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/i)
      const detailReadUrl = declaredDetailUrl(linkMatch?.[1])
      const { jobId, slug } = extractJobPathInfo(detailReadUrl)
      const title = stripTags(linkMatch?.[2])
      const { city, location } = normalizeIndiaLocation(locationValue)

      if (!detailReadUrl || !jobId || !slug || !title || !location) return null

      const card = {
        title,
        company: COMPANY_NAME,
        department: extractField(cardHtml, 'Category'),
        location,
        city,
        country: 'India',
        jobId,
        requisitionId: extractField(cardHtml, 'ID'),
        sourceUrl: buildDetailUrl({ jobId, slug }),
        applyUrl: buildDetailUrl({ jobId, slug }),
        employmentType: null,
        experienceRequired: null,
        minimumQualification: null,
        preferredQualification: null,
        requiredSkills: [],
        postingDate: null,
        closingDate: null,
        jobDescription: stripTags(cardHtml.match(/<div[^>]*class=["'][^"']*description[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]),
      }
      Object.defineProperty(card, 'detailReadUrl', { value: detailReadUrl })
      return card
    })
    .filter(Boolean)
}

export const extractJobDetail = (html = '', listing = {}) => {
  const lines = htmlToLines(html)
  const { city, location } = normalizeIndiaLocation(
    extractField(html, 'Job Locations') || listing.location,
  )
  const { jobDescription, requiredSkills } = extractDescriptionFields(lines)

  const applyMatch = String(html ?? '').match(
    /<a[^>]+href=["']([^"']*apply=yes[^"']*)["'][^>]*(?:class=["'][^"']*iCIMS_ApplyOnlineButton[^"']*["']|title=["']Apply for this job online["'])/i,
  )
  const rawApplyUrl = toAbsoluteUrl(applyMatch?.[1], ICIMS_HOST)
  let applyUrl = listing.applyUrl || listing.sourceUrl || null

  if (rawApplyUrl) {
    try {
      const parsed = new URL(rawApplyUrl)
      const canonical = new URL(parsed.pathname, parsed.origin)
      canonical.searchParams.set('apply', 'yes')
      if (parsed.searchParams.get('hashed')) {
        canonical.searchParams.set('hashed', parsed.searchParams.get('hashed'))
      }
      canonical.searchParams.set('mode', parsed.searchParams.get('mode') || 'apply')
      applyUrl = canonical.toString()
    } catch {
      applyUrl = rawApplyUrl
    }
  }

  return {
    title: stripTags(
      String(html ?? '').match(/<h1[^>]*class=["'][^"']*iCIMS_Header[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i)?.[1],
    ) || listing.title || null,
    company: listing.company || COMPANY_NAME,
    department: extractField(html, 'Category') || listing.department || null,
    location: location || listing.location || null,
    city: city || listing.city || null,
    country: listing.country || 'India',
    jobId: listing.jobId || null,
    requisitionId: extractField(html, 'ID') || listing.requisitionId || null,
    sourceUrl: listing.sourceUrl || null,
    applyUrl,
    employmentType: extractField(html, 'Type') || listing.employmentType || null,
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills,
    postingDate: null,
    closingDate: null,
    jobDescription: jobDescription || listing.jobDescription || null,
  }
}

export const extractNextPageUrl = (html = '') => {
  const document = readNativeDocument(html)
  const next = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'next'
    || node.tag === 'a' && /Next page of results/i.test(document.text(node)))
  return next.map(node => normalizeUrl(toAbsoluteUrl(node.attrs.href, ICIMS_HOST))).find(isValidListingsPageUrl) || null
}

export const createMaxLinearScraper = ({
  fetchText = defaultFetchText,
  maxJobs = null,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({
    fetchText: overrideFetchText,
    maxJobs: overrideMaxJobs = maxJobs,
    fetchImpl,
    signal,
  } = {}) {
    const fetchTextImpl = overrideFetchText || fetchText
    const read = async url => {
      signal?.throwIfAborted()
      const html = await fetchTextImpl(url, { fetchImpl, signal })
      signal?.throwIfAborted()
      return html
    }
    const careersHtml = await read(CAREERS_PAGE_URL)
    const { official, boardUrl } = readPublisher(careersHtml)
    if (!official) {
      throw new Error('MaxLinear careers page no longer matches the verified official public surface')
    }
    if (boardUrl !== INTERNATIONAL_JOBS_URL) {
      throw new Error('MaxLinear official careers handoff no longer points to the verified international iCIMS jobs board')
    }

    let pagesFetched = 1
    const nativeEvidence = {
      source: SOURCE, employerPublisherUrl: CAREERS_PAGE_URL, internationalJobsUrl: boardUrl,
      publisherJobCards: readPublishedJobCards(careersHtml),
      sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
    }
    const inventory = (status, reason) => ({
      status, reason, surface: CAREERS_PAGE_URL, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
      pagesFetched, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(),
    })
    const finish = jobs => {
      const evidence = inventory(jobs.length ? 'discovery-only' : 'coverage-gap', 'international-board-with-unknown-company-inventory')
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: nativeEvidence, configurable: true })
      return attachInventoryEvidence(jobs, evidence)
    }
    const publisherFailure = (error, classification) => Object.assign(new Error(error?.message || String(error), { cause: error }), {
      ...classification, status: error?.status, abortRetries: error?.abortRetries === true || classification.failureKind === 'blocked_or_access_denied',
      nativeEvidence, inventoryEvidence: inventory('coverage-gap', 'declared-international-board-access-or-verification-unavailable'),
      sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })

    const jobs = []
    const seenJobIds = new Set()
    const visitedListingPages = new Set()
    let nextPageUrl = boardUrl

    while (nextPageUrl && !visitedListingPages.has(nextPageUrl)) {
      visitedListingPages.add(nextPageUrl)
      let listingHtml
      try {
        listingHtml = await read(nextPageUrl)
      } catch (error) {
        signal?.throwIfAborted()
        throw publisherFailure(error, classifyScraperError(error))
      }
      pagesFetched++

      if (!hasOfficialJobsPageSignal(listingHtml)) {
        throw new Error('MaxLinear iCIMS listings page no longer matches the verified public jobs surface')
      }

      for (const listing of extractJobCards(listingHtml)) {
        if (!listing.jobId || seenJobIds.has(listing.jobId)) continue
        seenJobIds.add(listing.jobId)

        let job = listing

        try {
          const detailHtml = await read(listing.detailReadUrl)
          job = extractJobDetail(detailHtml, listing)
        } catch (error) {
          signal?.throwIfAborted()
          const classification = classifyScraperError(error)
          if (classification.failureKind === 'blocked_or_access_denied') throw publisherFailure(error, classification)
        }

        jobs.push({
          ...job,
          source: SOURCE,
          link: job.applyUrl || job.sourceUrl,
          scrapedAt: now(),
        })

        if (overrideMaxJobs && jobs.length >= overrideMaxJobs) {
          return finish(jobs)
        }
      }

      nextPageUrl = extractNextPageUrl(listingHtml)
    }

    return finish(jobs)
  },
})

export const run = async (options = {}) => createMaxLinearScraper().run(options)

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
