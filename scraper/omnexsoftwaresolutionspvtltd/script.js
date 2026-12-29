import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { loadConfig } from '../../scraper-support/utils/loadConfig.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export const SOURCE = 'omnexsoftwaresolutionspvtltd'
export const COMPANY = 'Omnex Software Solutions Pvt.Ltd.'
export const HOME_URL = 'https://www.omnexsystems.com/'
export const ABOUT_URL = 'https://www.omnexsystems.com/about/'
export const CAREERS_URL = 'https://careers.omnexsystems.com/Users/Jobs'
export const JOBS_API_URL = new URL('/Users/GetJobs', CAREERS_URL).href
export const LISTING_CLIENT_URL = new URL('/Scripts/UsersJobs.js', CAREERS_URL).href
export const CLIENT_ID = '27'
const PAGE_SIZE = 10
const MAX_LISTING_PAGES = 10

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const escapeRegExp = (value) => String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const decodeHtml = (value) => String(value ?? '')
  .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
  .replace(/&#(\d+);/g, (_, codePoint) => String.fromCodePoint(Number.parseInt(codePoint, 10)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;|&lsquo;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = decodeHtml(value)
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2012\u2013\u2014\u2015]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value) => normalizeWhitespace(
  String(value ?? '')
    .replace(/<(br|\/p|\/div|\/li|\/ul|\/ol|\/section|\/article)\b[^>]*>/gi, '\n')
    .replace(/<(p|div|li|ul|ol|section|article)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '),
)

const normalizeCountry = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null
  if (/^in$/i.test(normalized) || /^india$/i.test(normalized)) return 'India'
  return normalized
}

const buildLocation = (...parts) => {
  const normalizedParts = parts.map((part) => normalizeWhitespace(part)).filter(Boolean)
  return normalizedParts.length > 0 ? normalizedParts.join(', ') : null
}

const toIsoDate = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  const dotNetDateMatch = normalized.match(/^\/Date\((\d+)(?:[+-]\d+)?\)\/$/)
  if (dotNetDateMatch) {
    const date = new Date(Number.parseInt(dotNetDateMatch[1], 10))
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }

  const candidate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(normalized)
    ? `${normalized}Z`
    : normalized

  const date = new Date(candidate)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

export const extractHiddenInputValue = (html, fieldName) => {
  const fieldPattern = escapeRegExp(fieldName)
  const patterns = [
    new RegExp(
      `<input[^>]+(?:id|name)=["']${fieldPattern}["'][^>]+value=["']([^"']*)["'][^>]*>`,
      'i',
    ),
    new RegExp(
      `<input[^>]+value=["']([^"']*)["'][^>]+(?:id|name)=["']${fieldPattern}["'][^>]*>`,
      'i',
    ),
  ]

  for (const pattern of patterns) {
    const match = String(html ?? '').match(pattern)
    if (match) return normalizeWhitespace(match[1])
  }

  return null
}

const hasExactLink = (document, href, base) => document.nodes(node => node.tag === 'a'
  && URL.canParse(node.attrs.href, base) && new URL(node.attrs.href, base).href === href).length > 0

const hasCanonical = (document, url) => {
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return canonicals.length === 1 && canonicals[0].attrs.href === url
}

export const hasOfficialHomepageSignal = (html) => {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  if (titles.length !== 1 || document.nodes(node => node.tag === 'base').length > 0
    || !hasExactLink(document, CAREERS_URL, HOME_URL)) return false
  return titles[0] === 'Omnex Systems'
    || (titles[0].endsWith(' | Omnex') && hasCanonical(document, HOME_URL)
      && hasExactLink(document, ABOUT_URL, HOME_URL))
}

export const hasOfficialAboutSignal = (html) => {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  if (titles.length !== 1 || document.nodes(node => node.tag === 'base').length > 0
    || !hasExactLink(document, CAREERS_URL, ABOUT_URL)) return false
  if (titles[0] === 'About Omnex Systems') {
    return document.nodes(node => node.tag === 'p').some(node =>
      /Omnex Systems, LLC.*Ann Arbor, Michigan/i.test(document.text(node)))
  }
  return titles[0] === 'About Omnex Systems | Digitalization of Quality'
    && hasCanonical(document, ABOUT_URL)
    && document.nodes(node => node.tag === 'h1').some(node => document.text(node) === 'About Omnex Systems')
    && document.nodes(node => document.hasClass(node, 'abx-office')).some(node => {
      const office = document.text(node)
      return office.includes('Omnex Software Solutions Pvt Ltd.') && office.includes('Chennai, Tamil Nadu, India')
    })
}

export const hasOfficialCareersSignal = (html) => {
  const document = readNativeDocument(html)
  const hiddenInputs = document.nodes(node => node.tag === 'input' && node.attrs.type === 'hidden')
  const hiddenValue = (id) => {
    const fields = hiddenInputs.filter(node => node.attrs.id === id || node.attrs.name === id)
    return fields.length === 1 ? fields[0].attrs.value : null
  }
  return hiddenValue('hiddenFooterClientName') === COMPANY
    && hiddenValue('hdnClientId') === CLIENT_ID
    && document.nodes(node => node.tag === 'base').length === 0
    && document.nodes(node => node.tag === 'script' && node.attrs.src === '/Scripts/UsersJobs.js').length === 1
}

const hasListingClientSignal = (script) => /\bajaxGetCallWithParams\(\s*['"]\/Users\/GetJobs['"]\s*,\s*params\s*\)/.test(script)
  && /['"]ClientId['"]:\s*\$\(['"]#hdnClientId['"]\)\.val\(\)/.test(script)
  && /\b__currentPage\s*=\s*1,\s*__itemPerPage\s*=\s*10\b/.test(script)

const isOfficialListingRecord = (record) => {
  const company = normalizeWhitespace(record?.ClientName)
  const jobId = normalizeWhitespace(record?.Id)
  const title = normalizeWhitespace(record?.Title)

  return company === COMPANY
    && Boolean(jobId)
    && Boolean(title)
}

const unwrapListingsPayload = (payload) => {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.Jobs)) return payload.Jobs
  return null
}

export const isOfficialListingsPayload = (records) =>
  Array.isArray(unwrapListingsPayload(records))
  && unwrapListingsPayload(records).every((record) => isOfficialListingRecord(record))

export const buildListingsApiUrl = ({
  pageNumber = 1,
  rowsPerPage = PAGE_SIZE,
  sorting = '',
  clientId = CLIENT_ID,
  searchQuery = '',
  location = '',
  experience = '',
  jobType = '',
  skills = '',
} = {}) => {
  const url = new URL(JOBS_API_URL)
  url.searchParams.set('pageNumber', String(pageNumber))
  url.searchParams.set('rowsPerPage', String(rowsPerPage))
  url.searchParams.set('sorting', sorting)
  url.searchParams.set('ClientId', String(clientId))
  url.searchParams.set('SearchQuery', searchQuery)
  url.searchParams.set('Location', location)
  url.searchParams.set('Experience', experience)
  url.searchParams.set('JobType', jobType)
  url.searchParams.set('skills', skills)
  return url.toString()
}

export const buildJobDetailUrl = (jobId) => {
  const url = new URL('http://careers.omnexsystems.com/Users/Index')
  url.searchParams.set('JobId', String(jobId))
  return url.toString()
}

export const extractSearchResults = (records) => {
  const listingRecords = unwrapListingsPayload(records)

  if (!Array.isArray(listingRecords) || !isOfficialListingsPayload(records)) {
    throw new Error('Response is not the verified Omnex Software Solutions jobs feed')
  }

  return listingRecords
    .map((record) => {
      const country = normalizeCountry(record?.Country)
      if (country && country !== 'India') return null

      const jobId = normalizeWhitespace(record?.Id)
      const location = buildLocation(record?.City, record?.State, country)
      const city = normalizeWhitespace(record?.City)
      const description = stripTags(record?.Description)
      const sourceUrl = buildJobDetailUrl(jobId)

      return {
        title: normalizeWhitespace(record?.Title),
        company: COMPANY,
        department: null,
        location,
        city,
        country,
        jobId,
        requisitionId: jobId,
        sourceUrl,
        applyUrl: sourceUrl,
        employmentType: normalizeWhitespace(record?.Job_Type),
        experienceRequired: null,
        minimumQualification: null,
        preferredQualification: null,
        requiredSkills: [],
        postingDate: toIsoDate(record?.CreatedDate),
        closingDate: toIsoDate(record?.EndDate),
        jobDescription: description,
      }
    })
    .filter(Boolean)
}

const buildJobPostingFromRawJsonLd = (rawJson) => {
  if (!/"@type"\s*:\s*"JobPosting"/i.test(rawJson)) return null

  const readField = (fieldName) =>
    normalizeWhitespace(
      rawJson.match(new RegExp(`"${escapeRegExp(fieldName)}"\\s*:\\s*"([\\s\\S]*?)"`, 'i'))?.[1],
    )

  return {
    '@type': 'JobPosting',
    title: readField('title'),
    description: readField('description'),
    datePosted: readField('datePosted'),
    validThrough: readField('validThrough'),
    employmentType: readField('employmentType'),
    identifier: {
      name: normalizeWhitespace(
        rawJson.match(/"identifier"\s*:\s*\{[\s\S]*?"name"\s*:\s*"([\s\S]*?)"/i)?.[1],
      ),
      value: normalizeWhitespace(
        rawJson.match(/"identifier"\s*:\s*\{[\s\S]*?"value"\s*:\s*"([\s\S]*?)"/i)?.[1],
      ),
    },
    hiringOrganization: {
      name: normalizeWhitespace(
        rawJson.match(/"hiringOrganization"\s*:\s*\{[\s\S]*?"name"\s*:\s*"([\s\S]*?)"/i)?.[1],
      ),
    },
    jobLocation: {
      address: {
        addressLocality: readField('addressLocality'),
        addressRegion: readField('addressRegion'),
        addressCountry: readField('addressCountry'),
      },
    },
  }
}

const parseJobPostingJsonLd = (html) => {
  const scripts = [...String(html ?? '').matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>\s*([\s\S]*?)\s*<\/script>/gi,
  )]

  for (const [, rawJson] of scripts) {
    try {
      const parsed = JSON.parse(rawJson)
      if (Array.isArray(parsed)) {
        const match = parsed.find((item) => item?.['@type'] === 'JobPosting')
        if (match) return match
      } else if (parsed?.['@type'] === 'JobPosting') {
        return parsed
      }
    } catch {
      const fallbackJobPosting = buildJobPostingFromRawJsonLd(rawJson)
      if (fallbackJobPosting) return fallbackJobPosting
    }
  }

  return null
}

const readPrimaryAddress = (jobPosting = {}) => {
  const jobLocations = Array.isArray(jobPosting.jobLocation)
    ? jobPosting.jobLocation
    : [jobPosting.jobLocation]

  for (const jobLocation of jobLocations) {
    const address = jobLocation?.address || jobLocation
    if (address) return address
  }

  return {}
}

const extractJobDetail = (html, listing = {}) => {
  const jobPosting = parseJobPostingJsonLd(html)
  const footerClientName = extractHiddenInputValue(html, 'hiddenFooterClientName')

  if (footerClientName !== COMPANY) {
    throw new Error('Response is not the verified Omnex Software Solutions job detail page')
  }

  const hiringOrganizationName = normalizeWhitespace(jobPosting?.hiringOrganization?.name)
  const identifierName = normalizeWhitespace(jobPosting?.identifier?.name)

  if (!jobPosting || (hiringOrganizationName !== COMPANY && identifierName !== COMPANY)
    || normalizeWhitespace(jobPosting.title) !== listing.title) {
    throw new Error('Response is not the verified Omnex Software Solutions job detail page')
  }

  const address = readPrimaryAddress(jobPosting)
  const country = normalizeCountry(address.addressCountry)
  const description = stripTags(extractHiddenInputValue(html, 'hdnDescription'))
    || stripTags(jobPosting.description)

  return {
    company: COMPANY,
    location: buildLocation(address.addressLocality, address.addressRegion, country),
    city: normalizeWhitespace(address.addressLocality),
    country: country || listing.country,
    requisitionId: normalizeWhitespace(jobPosting?.identifier?.value) || listing.requisitionId,
    employmentType: normalizeWhitespace(jobPosting?.employmentType) || listing.employmentType,
    postingDate: toIsoDate(jobPosting?.datePosted) || listing.postingDate,
    closingDate: toIsoDate(jobPosting?.validThrough) || listing.closingDate,
    jobDescription: description || listing.jobDescription,
  }
}

const fail = (message, details = {}) => Object.assign(new Error(message), {
  abortRetries: true,
  failureKind: 'surface_drift_or_fail_closed',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  ...details,
})

const readPublic = async (url, { fetchImpl = fetch, signal, accept, mediaType }) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: fail('Omnex response exceeded the public read bound', { requestedUrl: url }),
    fetchImpl: (request, init) => fetchImpl(request, {
      ...init,
      credentials: 'omit',
      headers: { 'User-Agent': USER_AGENT, Accept: accept },
    }),
  })
  const body = Buffer.from(response.bodyBase64, 'base64').toString('utf8')
  const details = { status: response.status, requestedUrl: url, finalUrl: response.url }
  const challenged = response.headers['cf-mitigated'] === 'challenge' || response.headers['x-amzn-waf-action'] === 'challenge'
    || /<title[^>]*>\s*Just a moment|\bcf-chl-|\bchallenge-platform\b/i.test(body)
  if (challenged || [401, 403, 406, 407, 429, 451].includes(response.status)) {
    throw fail('Omnex public recruitment access blocked', { ...details, failureKind: 'blocked_or_access_denied' })
  }
  if (response.status >= 500 || response.status === 408) {
    throw Object.assign(new Error(`Omnex public request returned HTTP ${response.status}`), details)
  }
  if (response.status !== 200 || response.url !== url || !mediaType.test(response.headers['content-type'] ?? '')) {
    throw fail('Omnex public response did not match the exact declared URL and representation', details)
  }
  return body
}

const defaultFetchText = (url, options) => readPublic(url, {
  ...options,
  accept: url === LISTING_CLIENT_URL ? 'application/javascript,text/javascript' : 'text/html,application/xhtml+xml',
  mediaType: url === LISTING_CLIENT_URL ? /^(application|text)\/(x-)?javascript(?:;|$)/i : /^text\/html(?:;|$)/i,
})

const defaultFetchJson = async (url, options) => JSON.parse(await readPublic(url, {
  ...options,
  accept: 'application/json',
  mediaType: /^application\/json(?:;|$)/i,
}))

const collectListings = async (fetchJson, rowsPerPage) => {
  const records = []
  let reportedTotal = null
  let pagesFetched = 0
  for (let pageNumber = 1; pageNumber <= MAX_LISTING_PAGES; pageNumber += 1) {
    const payload = await fetchJson(buildListingsApiUrl({ pageNumber, rowsPerPage }))
    if (!isOfficialListingsPayload(payload)) throw fail('Response is not the verified Omnex Software Solutions jobs feed')
    const page = unwrapListingsPayload(payload)
    if (page.length > rowsPerPage) throw fail('Omnex jobs feed exceeded its requested page size')
    const total = Number.isSafeInteger(payload.TotalJobsCount) && payload.TotalJobsCount >= 0 ? payload.TotalJobsCount : null
    if (pageNumber > 1 && total !== reportedTotal) throw fail('Omnex jobs feed total changed during pagination')
    reportedTotal = total
    records.push(...page)
    pagesFetched += 1
    if (total === null || records.length === total) break
    if (records.length > total || page.length === 0) throw fail('Omnex jobs feed did not match its reported count')
  }
  if (new Set(records.map(record => normalizeWhitespace(record.Id))).size !== records.length) {
    throw fail('Omnex jobs feed returned duplicate role identities')
  }
  return { records, reportedTotal, pagesFetched }
}

export const createOmnexSoftwareSolutionsScraper = ({
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
  rowsPerPage = PAGE_SIZE,
} = {}) => ({
  async run({
    fetchImpl,
    signal,
    fetchText = (url) => defaultFetchText(url, { fetchImpl, signal }),
    fetchJson = (url) => defaultFetchJson(url, { fetchImpl, signal }),
    now = () => new Date().toISOString(),
  } = {}) {
    const homepageHtml = await fetchText(HOME_URL)
    if (!hasOfficialHomepageSignal(homepageHtml)) {
      throw fail('Response is not the verified Omnex Systems homepage')
    }

    const aboutHtml = await fetchText(ABOUT_URL)
    if (!hasOfficialAboutSignal(aboutHtml)) {
      throw fail('Response is not the verified Omnex Systems about page')
    }

    const careersHtml = await fetchText(CAREERS_URL)
    if (!hasOfficialCareersSignal(careersHtml)) {
      throw fail('Response is not the verified Omnex Software Solutions jobs page')
    }
    const clientScript = await fetchText(LISTING_CLIENT_URL)
    if (!hasListingClientSignal(clientScript)) throw fail('Omnex declared jobs listing query changed')

    const { records, reportedTotal, pagesFetched } = await collectListings(fetchJson, rowsPerPage)
    const listings = extractSearchResults(records)
    const selectedListings = Number.isInteger(maxJobs) ? listings.slice(0, maxJobs) : listings
    const jobs = []
    const verifiedAt = now()

    for (const listing of selectedListings) {
      const detailHtml = await fetchText(buildJobDetailUrl(listing.jobId))
      const detail = extractJobDetail(detailHtml, listing)
      if (detail.country !== 'India') continue

      jobs.push({
        ...listing,
        ...Object.fromEntries(
          Object.entries(detail).filter(([, value]) => value != null),
        ),
        source: SOURCE,
        link: listing.applyUrl || listing.sourceUrl,
        scrapedAt: verifiedAt,
      })
    }

    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      tenantId: CLIENT_ID,
      portalReportedTotal: reportedTotal,
      portalListingsObserved: records.length,
      portalInventoryComplete: reportedTotal !== null && records.length === reportedTotal,
      sourceScopeComplete: false,
      companyIndiaTotal: null,
      companyGlobalTotal: null,
      lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 4 + pagesFetched + selectedListings.length,
      verifiedAt, reason: reportedTotal === 0 ? 'omnex-tenant-feed-empty-company-inventory-unverified'
        : 'omnex-tenant-feed-company-inventory-unverified',
    })
  },
})

export const run = async (options = {}) => createOmnexSoftwareSolutionsScraper().run(options)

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
