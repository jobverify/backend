import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { decodeNativeEntities } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { loadConfig } from '../../scraper-support/utils/loadConfig.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { hydrateTurboHireJobs } from '../../scraper-support/utils/turboHireDetails.js'
import { turboHireWorkplaces } from '../../scraper-support/utils/turboHireNativeFacts.js'

import { TRUMINDS_SOFTWARE_SYSTEMS_CATALOG as PROVIDER_METADATA } from './catalog.js'
import { verifyCurrentTrumindsBoard, verifyCurrentTrumindsPublisher } from './currentPublisher.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export { PROVIDER_METADATA }
export const OFFICIAL_CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const ORIGIN = 'https://truminds.turbohire.co'
export const ORG_ID = PROVIDER_METADATA.orgId
export const BOARD_URL = PROVIDER_METADATA.handoffBoardUrl
export const API_BASE_URL = 'https://thapi.azurewebsites.net'
export const NOAUTH_TOKEN_URL = `${API_BASE_URL}/api/token/noauth`
export const FILTERED_JOBS_URL = `${API_BASE_URL}/api/careerpagev2/filteredjobs?orgId=${ORG_ID}&pageType=0`

const DEFAULT_HEADERS = {
  Origin: ORIGIN,
  Referer: BOARD_URL,
  'User-Agent': 'Mozilla/5.0',
  Accept: 'application/json, text/plain, */*',
}
const HTML_HEADERS = { 'User-Agent': DEFAULT_HEADERS['User-Agent'], Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }
const DETAIL_PATH = /^\/api\/publicjobs\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const ACCESS_TITLE = /<title[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Attention required|Verify you are human)/i
const accessRoute = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const currentFailure = (message, fields = {}) => firstPartyFailure(PROVIDER_METADATA.source, message, {
  failureKind: 'surface_drift_or_fail_closed', incompleteScope: true, sourceScopeComplete: false, ...fields,
})

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[\u2012\u2013\u2014\u2015]/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value) => normalizeWhitespace(
  String(value ?? '')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/ul|\/ol)\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n')
    .replace(/<p\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '),
)

const formatExperience = (experience = {}) => {
  const min = Number.isFinite(experience?.MinExp) ? experience.MinExp : null
  const max = Number.isFinite(experience?.MaxExp) ? experience.MaxExp : null

  if (min != null && max != null) {
    if (min === max) return `${min} year${min === 1 ? '' : 's'}`
    return `${min}-${max} years`
  }

  if (min != null) return `${min}+ years`
  if (max != null) return `Up to ${max} years`
  return null
}

const parseLocations = (value) => {
  if (!value) return []

  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const normalizeLocation = (value) => normalizeWhitespace(value)?.replace(/\s*,\s*/g, ', ') || null

const extractPrimaryLocation = (value) => normalizeLocation(parseLocations(value)[0]?.Address)

const extractCity = (location) => normalizeLocation(location)?.split(',')[0] || null

const isIndiaLocation = (location) => /\bindia\b/i.test(normalizeWhitespace(location) || '')

const buildPublicJobUrl = (jobIdObfuscated) => (
  jobIdObfuscated
    ? `${ORIGIN}/job/publicjobs/${jobIdObfuscated}`
    : null
)

const buildAuthenticatedHeaders = (accessToken = null) => {
  const headers = { ...DEFAULT_HEADERS }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  return headers
}

export const hasOfficialCareersSignal = (html) => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page) || ''

  return /Truminds \| Careers at Truminds \| Join Our Innovation-Driven Team/i.test(normalized)
    && /\bJob Positions\b/i.test(normalized)
    && /creative-MINDS/i.test(normalized)
    && /View Job Positions/i.test(normalized)
}

export const extractTurboHireHandoffUrl = (html) => {
  const match = String(html ?? '').match(
    /href=["'](https:\/\/truminds\.turbohire\.co\/careerpage\/2b7541be-4b35-4cd3-8ba3-09173acb3de9)["']/i,
  )
  return normalizeWhitespace(match?.[1]) || null
}

export const hasOfficialBoardSignal = (html) => {
  const page = String(html ?? '')
  return /<title>\s*Truminds Software Systems Private Limited\s*<\/title>/i.test(page)
    && /You need to enable JavaScript to run this app\./i.test(page)
}

export const extractPublicJobs = (payload = {}, { nativeWorkplaces = false } = {}) =>
  (Array.isArray(payload?.Result) ? payload.Result : [])
    .map((record) => {
      const title = decodeNativeEntities(record?.JobTitle).replace(/\s+/g, ' ').trim() || null
      const location = nativeWorkplaces ? turboHireWorkplaces(record?.Location).find(place => place.countryCode === 'IN')?.address
        : extractPrimaryLocation(record?.Location)
      const sourceUrl = buildPublicJobUrl(normalizeWhitespace(record?.JobIdObfuscated))

      if (!title || !location || !sourceUrl || !isIndiaLocation(location)) return null

      return {
        title,
        company: PROVIDER_METADATA.companyName,
        department: normalizeWhitespace(record?.Department),
        location,
        city: extractCity(location),
        country: 'India',
        jobId: normalizeWhitespace(record?.JobId),
        requisitionId: normalizeWhitespace(record?.JobCode) || normalizeWhitespace(record?.JobId),
        sourceUrl,
        applyUrl: sourceUrl,
        employmentType: normalizeWhitespace(record?.JobTypeV2) || null,
        experienceRequired: formatExperience(record?.Experience),
        minimumQualification: null,
        preferredQualification: null,
        requiredSkills: Array.isArray(record?.Skills)
          ? record.Skills.map((skill) => normalizeWhitespace(skill)).filter(Boolean)
          : [],
        postingDate: normalizeWhitespace(record?.PublishedDate),
        closingDate: normalizeWhitespace(record?.ExpiryDates?.CAREERPAGE),
        jobDescription: stripTags(record?.JobDescV2),
      }
    })
    .filter(Boolean)

function createCurrentReaders(fetchImpl) {
  async function read(url, { method = 'GET', headers, body, signal }, kind) {
    const endpoint = new URL(url)
    const detail = endpoint.origin === API_BASE_URL && !endpoint.username && !endpoint.password && !endpoint.hash
      && DETAIL_PATH.test(endpoint.pathname) && endpoint.search === '?fieldVisibility=CareerPage'
    const admitted = kind === 'html' ? method === 'GET' && [OFFICIAL_CAREERS_URL, BOARD_URL].includes(url)
      : method === 'GET' && (url === NOAUTH_TOKEN_URL || detail) || method === 'POST' && url === FILTERED_JOBS_URL && body === '{}'
    if (!admitted) throw currentFailure('Read is outside the reviewed public publisher and vacancy endpoints')
    const response = await boundedDeclaredPublicRead(url, {
      fetchImpl: (input, init) => fetchImpl(input, { ...init, headers, credentials: 'omit', cache: 'no-store' }),
      request: { method, ...(method === 'POST' ? { body } : {}) },
      overflowError: currentFailure('Public response exceeded its byte budget'), signal, timeoutMs: 30000,
    })
    signal?.throwIfAborted()
    const bytes = Buffer.from(response.bodyBase64, 'base64')
    const mitigation = ['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated']
      .some(header => response.headers[header]?.toLowerCase() === 'challenge')
    if ([401, 403, 429, 451].includes(response.status) || mitigation || accessRoute.test(response.headers.location ?? '')
      || ACCESS_TITLE.test(bytes.subarray(0, 8192).toString('utf8'))) {
      throw currentFailure(`Terminal public access response (HTTP ${response.status})`, {
        failureKind: 'blocked_or_access_denied', status: response.status,
      })
    }
    if (response.url !== url || response.status !== 200) {
      throw currentFailure(`Public response status or final URL changed (HTTP ${response.status})`, {
        status: response.status,
        ...(response.status >= 500 ? { failureKind: 'network_or_timeout' } : {}),
      })
    }
    const expected = kind === 'html' ? /^text\/html\b/i : /^application\/json\b/i
    if (!expected.test(response.headers['content-type'] ?? '')) throw currentFailure('Public response content type changed')
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      return kind === 'json' ? JSON.parse(text) : text
    } catch {
      throw currentFailure('Public response encoding or native JSON changed')
    }
  }
  return {
    fetchText: (url, { signal }) => read(url, { headers: HTML_HEADERS, signal }, 'html'),
    fetchJson: (url, request) => read(url, request, 'json'),
  }
}

export const createTrumindsSoftwareSystemsScraper = ({
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
} = {}) => ({
  async run(options = {}) {
    const legacy = !options.fetchImpl && typeof options.fetchText === 'function'
    const readers = createCurrentReaders(options.fetchImpl ?? globalThis.fetch)
    const fetchText = legacy ? options.fetchText : readers.fetchText
    const fetchJson = !options.fetchImpl && options.fetchJson ? options.fetchJson : readers.fetchJson
    const now = options.now || (() => new Date().toISOString())
    const { signal } = options
    signal?.throwIfAborted()

    async function verifyPublisher() {
      const careersHtml = await fetchText(OFFICIAL_CAREERS_URL, { signal })
      signal?.throwIfAborted()
      if (legacy) {
        if (!hasOfficialCareersSignal(careersHtml)) {
          throw new Error('Truminds official careers page no longer matches the verified public surface')
        }
        if (extractTurboHireHandoffUrl(careersHtml) !== BOARD_URL) {
          throw new Error('Truminds official careers page no longer exposes the verified TurboHire handoff')
        }
      }
      const boardUrl = legacy ? BOARD_URL : verifyCurrentTrumindsPublisher(careersHtml)
      const boardHtml = await fetchText(boardUrl, { signal })
      signal?.throwIfAborted()
      if (!legacy) verifyCurrentTrumindsBoard(boardHtml)
      else if (!hasOfficialBoardSignal(boardHtml)) {
        throw new Error('The official Truminds TurboHire board no longer matches the verified public surface')
      }
    }
    await verifyPublisher()

    const tokenPayload = await fetchJson(NOAUTH_TOKEN_URL, {
      method: 'GET',
      headers: buildAuthenticatedHeaders(),
      signal,
    })
    signal?.throwIfAborted()
    const visitorToken = tokenPayload?.access_token
    if (!legacy && (tokenPayload?.ShouldRedirect === true || tokenPayload?.shouldRedirect === true)) {
      throw currentFailure('The public TurboHire session explicitly requires access', { failureKind: 'blocked_or_access_denied' })
    }
    if (!legacy && (typeof visitorToken !== 'string' || !/^[!-~]+$/.test(visitorToken))) {
      throw currentFailure('The declared TurboHire anonymous visitor session is unavailable')
    }
    const authenticatedHeaders = buildAuthenticatedHeaders(visitorToken)

    const listingRequest = {
      method: 'POST',
      headers: {
        ...authenticatedHeaders,
        'Content-Type': 'application/json',
      },
      body: '{}',
      signal,
    }
    const listingsPayload = await fetchJson(FILTERED_JOBS_URL, listingRequest)
    signal?.throwIfAborted()

    const jobs = extractPublicJobs(listingsPayload, { nativeWorkplaces: !legacy }).map((job) => ({
      ...job,
      source: SOURCE,
      link: job.applyUrl || job.sourceUrl,
      scrapedAt: now(),
    }))

    const result = await hydrateTurboHireJobs({ source: SOURCE, orgId: ORG_ID, employer: PROVIDER_METADATA.officialBrandName,
      origin: ORIGIN, apiBaseUrl: API_BASE_URL, boardUrl: BOARD_URL, payload: listingsPayload, jobs,
      fetchJson, headers: authenticatedHeaders, listingUrl: FILTERED_JOBS_URL, listingRequest, maxJobs, signal, now,
      retainNativeProof: !legacy, verifyPublisher: legacy ? undefined : verifyPublisher,
      publisherProof: legacy ? null : { careersUrl: OFFICIAL_CAREERS_URL, declaredBoardUrl: BOARD_URL,
        employer: PROVIDER_METADATA.officialBrandName, declaredCountries: ['United States', 'India'] },
    })
    if (legacy) return result
    attachInventoryEvidence(result, { ...readInventoryEvidence(result), lifecycleCleanupAllowed: false })
    return attachSourceObservationEvidence(result, { source: SOURCE, recordKind: 'vacancy-rows',
      observedRecordCount: listingsPayload.Total, observedVacancyCount: listingsPayload.Total, sourceScopeComplete: false })
  },
})

export const SOURCE = PROVIDER_METADATA.source
export const run = async (options = {}) => createTrumindsSoftwareSystemsScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    const result = await saveToDB(jobs, SOURCE)
    console.log('DB result:', result)
  }
}
