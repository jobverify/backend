import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { CANONICAL_CITIES } from '../../scraper-support/utils/cities.js'
import { fetchJsonWithRetry, fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { NICE_INDIA_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = NICE_INDIA_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const CAREERS_LANDING_URL = PROVIDER_METADATA.officialCareersLandingUrl
export const GREENHOUSE_BOARD_URL = PROVIDER_METADATA.greenhouseBoardUrl
export const GREENHOUSE_JOBS_API_URL = PROVIDER_METADATA.greenhouseJobsApiUrl
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2012\u2013\u2014\u2015]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const decodeRepeatedHtmlEntities = (value, maxPasses = 4) => {
  let current = String(value ?? '')

  for (let index = 0; index < maxPasses; index += 1) {
    const decoded = decodeHtmlEntities(current)
    if (decoded === current) break
    current = decoded
  }

  return current.replace(/\u00a0/g, ' ').trim()
}

const toComparableBrand = (value) => String(value ?? '')
  .replace(/[^a-z0-9]+/gi, '')
  .toLowerCase()

const extractOfficeLocations = (job = {}) =>
  (Array.isArray(job?.offices) ? job.offices : [])
    .map((office) => normalizeWhitespace(office?.location || office?.name))
    .filter(Boolean)

const chooseIndiaLocation = (job = {}) => {
  const location = normalizeWhitespace(job?.location?.name)
  if (!location) return null
  if (/^India(?: - Remote)?$/i.test(location)) return { location, city: null }

  // Ancillary offices, publisher filters and descriptions cannot replace the
  // posting's own primary location.
  const match = /^(?:India - ([^,]+)|([^,]+), India)$/i.exec(location)
  const label = (match?.[1] ?? match?.[2])?.toLowerCase()
  if (!label || !Object.hasOwn(CANONICAL_CITIES, label)) return null
  return { location, city: CANONICAL_CITIES[label] }
}

const inferRemoteStatus = ({ location, officeLocations, decodedDescription }) => {
  const haystack = [location, ...officeLocations, decodedDescription]
    .filter(Boolean)
    .join(' | ')

  if (/\bhybrid\b/i.test(haystack)) return 'Hybrid'
  if (/\bremote\b/i.test(haystack)) return 'Remote'
  if (/\bon[\s-]?site\b/i.test(haystack)) return 'On-site'
  return 'On-site'
}

export const buildGreenhouseJobsApiUrl = () => `${GREENHOUSE_JOBS_API_URL}?content=true`

const greenhouseAnchorPattern = /^https:\/\/(?:boards\.eu|job-boards)\.greenhouse\.io\/nice\/jobs\/(\d+)\?gh_jid=\1$/i
const readGreenhouseAnchors = (document) => document.nodes(node => node.tag === 'a'
  && greenhouseAnchorPattern.test(node.attrs.href ?? ''))

export const extractGreenhouseJobLinks = (html) => [...new Set(
  readGreenhouseAnchors(readNativeDocument(html ?? '')).map(node => node.attrs.href),
)]

const readOfficialCareersSurface = (html) => {
  const document = readNativeDocument(html ?? '')
  const titles = document.nodes(node => node.tag === 'title' && typeof node.raw === 'string')
  if (titles.length !== 1 || !document.nodes(node => node.tag === 'h1' && document.text(node) === 'Careers at NiCE').length) {
    return null
  }

  const title = normalizeWhitespace(titles[0].raw)
  const anchors = readGreenhouseAnchors(document)
  const jobIds = new Set(anchors.map(node => greenhouseAnchorPattern.exec(node.attrs.href)[1]))
  if (jobIds.size < 3) return null

  if (title === 'Careers at NiCE') {
    const searchLabel = document.nodes(node => node.tag === 'label' && document.text(node) === 'Search Jobs')
    const puneLabel = document.nodes(node => ['div', 'p', 'span', 'option'].includes(node.tag)
      && document.text(node) === 'India - Pune')
    return searchLabel.length && puneLabel.length ? { puneJobIds: null } : null
  }
  if (title !== 'Careers at NiCE | NiCE') return null

  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const search = document.nodes(node => node.tag === 'input' && node.attrs.name === 'q'
    && node.attrs.placeholder === 'Search Jobs')
  const locationSelect = document.nodes(node => node.tag === 'select' && node.attrs.name === 'location'
    && node.attrs.id === 'filterLocation')
  if (canonical.length !== 1 || canonical[0].attrs.href !== CAREERS_LANDING_URL || search.length !== 1
    || locationSelect.length !== 1) return null

  const selection = document.nodes(node => node.tag === 'option' && Object.hasOwn(node.attrs, 'selected'), locationSelect[0])
  if (selection.length !== 1 || selection[0].attrs.value !== 'India - Pune'
    || document.text(selection[0]) !== 'India - Pune') return null

  const puneJobIds = new Set(anchors.filter(anchor => document.nodes(node => node.tag === 'p'
    && document.text(node) === 'India - Pune', anchor).length)
    .map(node => greenhouseAnchorPattern.exec(node.attrs.href)[1]))
  return puneJobIds.size >= 3 ? { puneJobIds } : null
}

export const hasOfficialCareersSignal = (html) => Boolean(readOfficialCareersSurface(html))

export const normalizeGreenhouseJobUrl = (value, jobId) => {
  const canonicalJobId = normalizeWhitespace(jobId)
  if (!/^\d+$/.test(canonicalJobId ?? '')) return null

  try {
    const url = new URL(String(value ?? ''))
    const normalizedHost = url.hostname.replace(/^www\./i, '').toLowerCase()
    const normalizedPathname = url.pathname.replace(/\/+$/, '')

    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash
      || !['boards.eu.greenhouse.io', 'job-boards.greenhouse.io'].includes(normalizedHost)) {
      return null
    }
    const declaredIds = url.searchParams.getAll('gh_jid')
    if (declaredIds.length && (declaredIds.length !== 1 || declaredIds[0] !== canonicalJobId)) return null
    if (normalizedPathname !== `/nice/jobs/${canonicalJobId}`) return null

    return `https://boards.eu.greenhouse.io/nice/jobs/${canonicalJobId}?gh_jid=${canonicalJobId}`
  } catch {
    return null
  }
}

export const extractIndiaJobsFromGreenhousePayload = (
  payload,
  {
    scrapedAt = new Date().toISOString(),
  } = {},
) => {
  const jobs = Array.isArray(payload?.jobs) ? payload.jobs : null
  if (!jobs) {
    throw new Error('NICE India Greenhouse jobs API response no longer matches the expected payload')
  }

  return jobs.flatMap((job) => {
    const indiaLocation = chooseIndiaLocation(job)
    if (!indiaLocation) return []
    const { location, city } = indiaLocation
    const sourceUrl = normalizeGreenhouseJobUrl(job?.absolute_url, job?.id)
    const title = normalizeWhitespace(job?.title)
    const decodedDescription = decodeRepeatedHtmlEntities(job?.content)
    const remoteStatus = inferRemoteStatus({
      location,
      officeLocations: extractOfficeLocations(job),
      decodedDescription,
    })

    if (toComparableBrand(job?.company_name) && toComparableBrand(job?.company_name) !== 'nice') {
      throw new Error('NICE India Greenhouse payload no longer matches the verified company identity')
    }

    if (!sourceUrl || !title) {
      throw new Error('NICE India Greenhouse payload no longer exposes the verified detail links and India location fields')
    }

    return [{
      title,
      company: COMPANY,
      location,
      city,
      country: 'India',
      link: sourceUrl,
      applyUrl: `${sourceUrl}#application`,
      sourceUrl,
      source: SOURCE,
      jobId: job?.id ?? null,
      requisitionId: normalizeWhitespace(job?.requisition_id),
      department: normalizeWhitespace(job?.departments?.[0]?.name),
      employmentType: null,
      experienceRequired: null,
      jobDescription: decodedDescription || null,
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: normalizeWhitespace(job?.updated_at || job?.first_published),
      remoteStatus,
      scrapedAt,
    }]
  })
}

const readPublicSurface = async (url, signal, json = false) => {
  const fetch = json ? fetchJsonWithRetry : fetchTextWithRetry
  let result
  try {
    result = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      credentials: 'omit',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: json ? 'application/json' : 'text/html,application/xhtml+xml',
      },
      label: SOURCE,
      timeoutMs: 15000,
      attempts: 1,
      includeResponseMetadata: true,
      signal,
    })
  } catch (error) {
    signal?.throwIfAborted()
    if ((error?.status ?? error?.cause?.status) === 429) error.abortRetries = true
    throw error
  }
  if (result.status !== 200 || result.url !== url) {
    throw new Error('NICE India public response did not match the configured surface')
  }
  return json ? result.payload : result.html
}

export const createNiceIndiaScraper = ({
  maxJobs = null,
} = {}) => ({
  async run({
    signal,
    fetchText = (url) => readPublicSurface(url, signal),
    fetchJson = (url) => readPublicSurface(url, signal, true),
    now = () => new Date().toISOString(),
  } = {}) {
    const careersHtml = await fetchText(CAREERS_URL)
    const careers = readOfficialCareersSurface(careersHtml)
    if (!careers) {
      throw new Error('NICE India verified first-party careers page no longer matches the official public surface')
    }

    const boardUrl = buildGreenhouseJobsApiUrl()
    const payload = await fetchJson(boardUrl, { method: 'GET' })
    const checkedAt = now()
    const jobs = extractIndiaJobsFromGreenhousePayload(payload, { scrapedAt: checkedAt })
    const boardPune = new Set(jobs.filter(job => job.city === 'Pune').map(job => String(job.jobId)))
    const publisherPune = careers.puneJobIds
    const mismatch = publisherPune && (boardPune.size !== publisherPune.size
      || [...publisherPune].some(id => !boardPune.has(id)))
    return attachInventoryEvidence(Number.isFinite(maxJobs) ? jobs.slice(0, maxJobs) : jobs, {
      status: 'coverage-gap',
      surface: boardUrl,
      firstParty: true,
      listingComplete: false,
      lifecycleCleanupAllowed: false,
      pagesFetched: 1,
      verifiedAt: checkedAt,
      reason: mismatch ? 'nice-pune-publisher-and-greenhouse-rosters-differ' : 'nice-configured-board-only',
    })
  },
})

export const run = async (options = {}) => createNiceIndiaScraper(options).run(options)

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
