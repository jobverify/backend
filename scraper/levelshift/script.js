import https from 'node:https'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { activeHead, activeIframeDeclarations, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { normalizeScrapedJob } from '../../scraper-support/utils/normalizeScrapedJob.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'levelshift'
export const COMPANY = 'LevelShift'
export const LEGACY_HOMEPAGE_URL = 'https://preludesys.com/'
export const REBRAND_TARGET_URL = 'https://levelshift.com/?utm_source=preludesys.com&utm_medium=referral&utm_campaign=splash'
export const HOMEPAGE_URL = 'https://levelshift.com/'
export const CAREERS_PAGE_URL = 'https://levelshift.com/careers'
export const INDIA_LISTING_PAGE_URL = 'https://levelshift.com/careers/current-job-openings'
export const INDIA_JOB_LISTING_URL = 'https://careersindia.levelshift.com/apply/job/listing?id=1782'
export const INDIA_EMBEDDED_LISTING_URL = 'https://careersindia.levelshift.com/apply/job/listing?id=1782&embed=true'
export const INDIA_LISTING_API_URL = 'https://careersindia.levelshift.com/public/listingdata'
export const INDIA_ACCOUNT_ID = '1782'
export const INDIA_COUNTRY_CODE = 'ind'
export const LISTING_PAGE_SIZE = 50
export const VERIFIED_ON = '2026-12-29'
export const VERIFIED_SURFACE_SUMMARY = 'The current branded India openings page declares the LevelShift account 1782 embedded public listing. Guarded HTTPS verification retrieved 14 role records matching the native India-filtered total, with explicit Chennai, India locations, substantive criteria and matching recruiter detail links. Company-wide scope and application state remain unverified, and cleanup is disabled.'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const CERTIFICATE_ERROR_CODES = new Set([
  'CERT_HAS_EXPIRED',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
])

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/\r\n?/g, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const stripHtml = (value) => normalizeWhitespace(
  String(value ?? '')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, ' ')
    .replace(/<p\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '),
)

const getHrefMatches = (html) => [...String(html ?? '').matchAll(/href=["']([^"']+)["']/gi)]
  .map((match) => match[1])

export const hasVerifiedLegacyHomepageSignal = (html) => {
  const normalized = normalizeWhitespace(html).toLowerCase()
  const hrefs = getHrefMatches(html)
  const hasLegacySplashSignal = normalized.includes('levelshift - preludesys')
    && normalized.includes('preludesys is now levelshift')
    && normalized.includes('info@preludesys.com')
    && hrefs.includes(REBRAND_TARGET_URL)

  // PreludeSys now sometimes lands directly on the rebranded LevelShift homepage.
  return hasLegacySplashSignal || hasOfficialHomepageSignal(html)
}

export const hasOfficialHomepageSignal = (html) => {
  const normalized = normalizeWhitespace(html).toLowerCase()
  return normalized.includes('ai transformation partner for enterprises | levelshift')
    && normalized.includes('careers')
}

export const hasOfficialCareersSignal = (html) => {
  const normalized = normalizeWhitespace(html).toLowerCase()
  const hrefs = getHrefMatches(html)
  return normalized.includes('careers at levelshift - join our team')
    && normalized.includes('openings @ levelshift')
    && hrefs.includes('/careers/current-us-job-openings')
    && hrefs.includes('/careers/current-job-openings')
}

const hasCurrentIndiaOpeningsSignal = (html) => {
  if (!activeHead(html).titles.includes('Current Job Openings in India | LevelShift')) return false
  const document = readNativeDocument(html)
  const [canonical, extraCanonical] = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const declared = activeIframeDeclarations(html).filter(frame => frame.label === 'LevelShift India Careers Portal')
  return canonical?.attrs.href === INDIA_LISTING_PAGE_URL && !extraCanonical
    && document.nodes(node => node.tag === 'h1').some(node => document.text(node) === 'Current India Job Openings')
    && declared.length === 1 && declared[0].href === INDIA_EMBEDDED_LISTING_URL
}

export const hasOfficialIndiaOpeningsSignal = (html) => {
  if (hasCurrentIndiaOpeningsSignal(html)) return true
  const normalized = normalizeWhitespace(html).toLowerCase()
  const hrefs = getHrefMatches(html)
  return activeHead(html).titles.includes('Current Job Openings - Careers at LevelShift')
    && normalized.includes('current india job openings')
    && normalized.includes('careers portal directly')
    && hrefs.includes(INDIA_JOB_LISTING_URL)
}

export const extractIndiaJobListingUrl = (html) => {
  if (hasCurrentIndiaOpeningsSignal(html)) return INDIA_EMBEDDED_LISTING_URL
  for (const href of getHrefMatches(html)) {
    if (href === INDIA_JOB_LISTING_URL) {
      return href
    }
  }

  return null
}

const hasVerifiedEmbeddedListing = (html) => {
  if (!activeHead(html).titles.includes('Job Listing')) return false
  const document = readNativeDocument(html)
  const [script, duplicate] = document.nodes(node => node.tag === 'script' && node.attrs.id === '__NEXT_DATA__')
  if (!script || duplicate) return false
  try {
    const data = JSON.parse(script.raw)
    return data.page === '/apply/job/listing' && data.assetPrefix === 'https://cloud.hirewand.com'
      && data.query?.id === INDIA_ACCOUNT_ID && data.query?.embed === 'true'
      && data.props?.pageProps?.id === INDIA_ACCOUNT_ID && data.props?.pageProps?.embed === 'true'
      && document.nodes(node => node.tag === 'script'
        && /^https:\/\/cloud\.hirewand\.com\/_next\/static\/chunks\/pages\/apply\/job\/listing-[0-9a-f]+\.js$/.test(node.attrs.src ?? '')).length === 1
  } catch {
    return false
  }
}

export const buildIndiaListingUrl = ({ offset = 0, limit = LISTING_PAGE_SIZE } = {}) =>
  `${INDIA_LISTING_API_URL}?accountid=${INDIA_ACCOUNT_ID}&limit=${limit}&offset=${offset}`

export const buildIndiaListingFilter = () => JSON.stringify({ country: INDIA_COUNTRY_CODE })

const buildIndiaListingFormData = () => {
  const form = new FormData()
  form.append('filterjson', buildIndiaListingFilter())
  return form
}

const isLevelshiftIndiaApiHost = (url) => {
  try {
    return new URL(url).hostname.toLowerCase() === 'careersindia.levelshift.com'
  } catch {
    return false
  }
}

const isCertificateVerificationFailure = (error) => {
  const code = String(error?.code || error?.cause?.code || '').trim()
  const message = String(error?.message || error?.cause?.message || '').trim()

  return CERTIFICATE_ERROR_CODES.has(code)
    || /unable to verify the first certificate|self[- ]signed certificate|certificate/i.test(message)
}

const serializeFallbackBody = (body) => {
  if (body == null) {
    return null
  }

  if (body instanceof URLSearchParams) {
    return body.toString()
  }

  if (body instanceof FormData) {
    const params = new URLSearchParams()
    for (const [key, value] of body.entries()) {
      params.append(key, String(value))
    }
    return params.toString()
  }

  if (typeof body === 'string') {
    return body
  }

  throw new Error('LevelShift insecure JSON fallback received an unsupported request body')
}

const insecureFetchJson = (url, {
  method = 'GET',
  headers = {},
  body = null,
  timeoutMs = 15000,
} = {}) => new Promise((resolve, reject) => {
  const serializedBody = serializeFallbackBody(body)
  const requestHeaders = {
    ...headers,
  }

  if (serializedBody != null) {
    if (!Object.keys(requestHeaders).some((key) => key.toLowerCase() === 'content-type')) {
      requestHeaders['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8'
    }
    requestHeaders['Content-Length'] = Buffer.byteLength(serializedBody)
  }

  const request = https.request(url, {
    method,
    headers: requestHeaders,
    rejectUnauthorized: true,
  }, (response) => {
    const chunks = []

    response.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    })

    response.on('end', () => {
      const responseBody = Buffer.concat(chunks).toString('utf8')
      const status = Number(response.statusCode || 0)

      if (status < 200 || status >= 300) {
        reject(new Error(`HTTP ${status} for ${url}`))
        return
      }

      try {
        resolve(JSON.parse(responseBody))
      } catch (error) {
        reject(error)
      }
    })
  })

  request.setTimeout(timeoutMs, () => {
    request.destroy(new Error(`Request timed out after ${timeoutMs}ms for ${url}`))
  })

  request.on('error', reject)

  if (serializedBody != null) {
    request.write(serializedBody)
  }

  request.end()
})

const createTimeoutSignal = (timeoutMs) => {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return undefined
  }

  if (typeof AbortSignal?.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs)
  }

  const controller = new AbortController()
  setTimeout(() => controller.abort(), timeoutMs)
  return controller.signal
}

const requestSignal = (timeoutMs, signal) => {
  const timeout = createTimeoutSignal(timeoutMs)
  return signal && timeout ? AbortSignal.any([signal, timeout]) : signal || timeout
}

export const defaultFetchText = async (url, {
  fetchImpl = fetch,
  timeoutMs = 15000,
  signal,
} = {}) => {
  const options = {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    redirect: 'manual', credentials: 'omit', signal: requestSignal(timeoutMs, signal),
  }
  let requested = url
  let response = await fetchImpl(requested, options)
  if (url === LEGACY_HOMEPAGE_URL && response.url === url && response.status === 301
    && !isHttpAccessChallenge(response) && response.headers?.get?.('location') === HOMEPAGE_URL) {
    requested = HOMEPAGE_URL
    response = await fetchImpl(requested, options)
  }
  if (response.status !== 200 || response.url !== requested || isHttpAccessChallenge(response)) throw buildHttpError(response, requested)
  const html = await response.text()
  if (/<title[^>]*>\s*Just a moment|\bcf-chl-|\bchallenge-platform\b/i.test(html)) {
    throw Object.assign(new Error(`Access challenge: HTTP ${response.status} for ${requested}`), {
      status: response.status, accessChallenge: true, abortRetries: true, failureKind: 'blocked_or_access_denied',
    })
  }
  return html
}

export const defaultFetchJson = async (url, {
  fetchImpl = fetch,
  insecureFetchJsonImpl = insecureFetchJson,
  timeoutMs = 15000,
  signal,
  verifiedCurrentListing = false,
  ...options
} = {}) => {
  const requestInit = {
    method: options.method || 'GET',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8',
      ...(options.headers || {}),
    },
    body: options.body,
    redirect: 'manual', credentials: 'omit', signal: requestSignal(timeoutMs, signal),
  }

  try {
    const response = await fetchImpl(url, requestInit)

    if (!response.ok || isHttpAccessChallenge(response)) throw buildHttpError(response, url)
    if (verifiedCurrentListing && (response.status !== 200 || response.url !== url
      || !/^application\/json(?:;|$)/i.test(response.headers?.get?.('content-type') ?? ''))) {
      throw new Error(`LevelShift native India listing response identity or content type changed at ${url}`)
    }

    return response.json()
  } catch (error) {
    if (verifiedCurrentListing || !isLevelshiftIndiaApiHost(url) || !isCertificateVerificationFailure(error)) {
      throw error
    }

    const fallbackHeaders = {
      ...requestInit.headers,
    }
    const fallbackBody = serializeFallbackBody(requestInit.body)

    if (
      fallbackBody != null
      && !Object.keys(fallbackHeaders).some((key) => key.toLowerCase() === 'content-type')
    ) {
      fallbackHeaders['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8'
    }

    return insecureFetchJsonImpl(url, {
      method: requestInit.method,
      headers: fallbackHeaders,
      body: fallbackBody,
      timeoutMs,
    })
  }
}

const extractLocation = (record = {}) => {
  const locations = record?.jobdetails?.location_arr?.value
  const location = Array.isArray(locations)
    ? normalizeWhitespace(locations.join(', '))
    : normalizeWhitespace(locations)

  if (!location) {
    return { location: 'India', city: null }
  }

  const city = normalizeWhitespace(location.split(',')[0])
  return {
    location,
    city: city || null,
  }
}

const extractRequiredSkills = (record = {}) => {
  const skills = record?.needjson?.skills

  if (!Array.isArray(skills)) return []

  return [...new Set(
    skills.flatMap((skillGroup) => (Array.isArray(skillGroup?.skill) ? skillGroup.skill : []))
      .map((skill) => normalizeWhitespace(skill?.display ?? skill))
      .filter(Boolean),
  )]
}

const extractExperienceRequired = (record = {}) =>
  normalizeWhitespace(record?.needjson?.profileactivetime?.display ?? null)

const hasIndiaLocation = (record) => {
  const raw = record?.jobdetails?.location_arr?.value
  const locations = Array.isArray(raw) ? raw : [raw]
  return locations.length > 0 && locations.every(location => typeof location === 'string'
    && /(?:^|,\s*)India$/i.test(location.trim()))
}

const hasVerifiedJobDetail = (value, jobId) => {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return url.origin === 'https://app.recruber.com' && !url.username && !url.password && !url.hash
    && url.pathname === '/apply/job/detail' && url.searchParams.getAll('jid').join(',') === jobId
    && url.searchParams.getAll('cpid').join(',') === INDIA_ACCOUNT_ID
}

export const extractSearchResults = (payload = {}, { verifiedCurrentListing = false } = {}) =>
  (Array.isArray(payload?.jobs?.requirements) ? payload.jobs.requirements : [])
    .filter((record) => Boolean(normalizeWhitespace(record?.title)))
    .filter((record) => Boolean(normalizeWhitespace(record?.jobURL)))
    .map((record) => {
      const { location, city } = extractLocation(record)
      const title = normalizeWhitespace(record.title)
      const applyUrl = normalizeWhitespace(record.jobURL)
      const jobId = normalizeWhitespace(record._id)
      const jobDescription = verifiedCurrentListing ? extractActiveDescription(record.jdText) : stripHtml(record.jdText)

      if (!title || !applyUrl || !jobId || !jobDescription) {
        return null
      }
      if (verifiedCurrentListing && (!hasIndiaLocation(record) || !hasVerifiedJobDetail(applyUrl, jobId)
        || !Number.isFinite(Date.parse(record.created_at)))) return null

      return normalizeScrapedJob({
        title,
        company: COMPANY,
        location,
        city,
        jobId,
        requisitionId: jobId,
        applyUrl,
        sourceUrl: applyUrl,
        companyCareerPage: INDIA_JOB_LISTING_URL,
        companyDomain: 'levelshift.com',
        atsPlatform: 'official-first-party-candidate-portal',
        country: 'India',
        jobDescription,
        experienceRequired: extractExperienceRequired(record),
        requiredSkills: extractRequiredSkills(record),
        postingDate: record.created_at,
      }, {
        companyName: COMPANY,
        companyCareerPage: INDIA_JOB_LISTING_URL,
        companyDomain: 'levelshift.com',
        atsPlatform: 'official-first-party-candidate-portal',
        countryFilter: 'India',
      })
    })
    .filter(Boolean)

const hasVerifiedIndiaAccount = (payload) => payload?.status === 'success'
  && payload.accountInfo?.name === COMPANY && String(payload.accountInfo.account_id) === INDIA_ACCOUNT_ID
  && ['www.levelshift.com', 'levelshift.com', 'https://levelshift.com/', 'https://www.levelshift.com/'].includes(payload.accountInfo.url)
  && payload.accountInfo.country === 'India'

async function readCurrentIndiaListing(fetchJson, requestOptions, now) {
  const jobs = []
  const observedIds = new Set()
  let reportedTotal = null
  let pagesFetched = 0
  for (let offset = 0; ; offset += LISTING_PAGE_SIZE) {
    requestOptions.signal?.throwIfAborted()
    const payload = await fetchJson(buildIndiaListingUrl({ offset }), {
      ...requestOptions, method: 'POST', body: buildIndiaListingFormData(), verifiedCurrentListing: true,
    })
    requestOptions.signal?.throwIfAborted()
    const page = payload?.jobs
    const total = page?.matchCount
    if (!hasVerifiedIndiaAccount(payload) || !Array.isArray(page?.requirements) || page.offset !== offset
      || !Number.isSafeInteger(total) || total < offset || total > 5000 || (reportedTotal != null && total !== reportedTotal)
      || page.requirements.length !== Math.min(LISTING_PAGE_SIZE, total - offset)) {
      throw new Error('LevelShift current India listing no longer matches the verified account or pagination contract')
    }
    for (const row of page.requirements) {
      const jobId = String(row?._id ?? '')
      if (!/^\d+$/.test(jobId) || observedIds.has(jobId)) throw new Error('LevelShift current India listing job identity changed')
      observedIds.add(jobId)
    }
    jobs.push(...extractSearchResults(payload, { verifiedCurrentListing: true }))
    reportedTotal = total
    pagesFetched++
    if (offset + page.requirements.length === total) break
  }

  const listingComplete = jobs.length > 0 && jobs.length === reportedTotal
  const result = jobs.map(job => ({ ...job, sourceScopeComplete: false, lifecycleCleanupAllowed: false }))
  attachSourceObservationEvidence(result, {
    source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: observedIds.size, observedVacancyCount: observedIds.size,
    sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null,
  })
  return attachInventoryEvidence(result, {
    status: listingComplete ? 'complete-inventory' : 'coverage-gap', surface: INDIA_EMBEDDED_LISTING_URL,
    firstParty: true, listingComplete, pagesFetched, reportedTotal,
    indiaFacetCount: listingComplete ? jobs.length : null, verifiedAt: now(), lifecycleCleanupAllowed: false,
    reason: listingComplete ? 'verified-levelshift-india-filtered-listing' : 'levelshift-india-listing-role-qualification-incomplete',
  })
}

export const createLevelshiftScraper = () => ({
  async run({ fetchText = defaultFetchText, fetchJson = defaultFetchJson, fetchImpl, signal, now = () => new Date() } = {}) {
    const requestOptions = { fetchImpl, signal }
    const readText = async (url) => {
      signal?.throwIfAborted()
      const text = await fetchText(url, requestOptions)
      signal?.throwIfAborted()
      return text
    }
    const legacyHomepageHtml = await readText(LEGACY_HOMEPAGE_URL)
    if (!hasVerifiedLegacyHomepageSignal(legacyHomepageHtml)) {
      throw new Error('LevelShift legacy PreludeSys homepage no longer confirms the verified rebrand handoff')
    }

    const homepageHtml = await readText(HOMEPAGE_URL)
    if (!hasOfficialHomepageSignal(homepageHtml)) {
      throw new Error('LevelShift verified official homepage no longer matches the known public surface')
    }

    const careersHtml = await readText(CAREERS_PAGE_URL)
    if (!hasOfficialCareersSignal(careersHtml)) {
      throw new Error('LevelShift verified careers page no longer matches the known public surface')
    }

    const indiaOpeningsHtml = await readText(INDIA_LISTING_PAGE_URL)
    if (!hasOfficialIndiaOpeningsSignal(indiaOpeningsHtml)) {
      throw new Error('LevelShift verified India openings page no longer matches the known public surface')
    }

    const verifiedListingUrl = extractIndiaJobListingUrl(indiaOpeningsHtml)
    if (verifiedListingUrl === INDIA_EMBEDDED_LISTING_URL) {
      if (!hasVerifiedEmbeddedListing(await readText(verifiedListingUrl))) {
        throw new Error('LevelShift India embedded listing no longer matches the verified employer portal')
      }
      return readCurrentIndiaListing(fetchJson, requestOptions, now)
    }
    if (verifiedListingUrl !== INDIA_JOB_LISTING_URL) {
      throw new Error('LevelShift India openings page no longer links to the verified first-party jobs portal')
    }

    const jobs = []
    const seenJobIds = new Set()
    let offset = 0

    while (true) {
      const payload = await fetchJson(buildIndiaListingUrl({ offset }), {
        ...requestOptions,
        method: 'POST',
        body: buildIndiaListingFormData(),
      })

      const pageJobs = extractSearchResults(payload)

      if (pageJobs.length === 0) {
        break
      }

      for (const job of pageJobs) {
        if (seenJobIds.has(job.jobId)) continue
        seenJobIds.add(job.jobId)
        jobs.push(job)
      }

      const matchCount = Number(payload?.jobs?.matchCount ?? 0)
      offset += LISTING_PAGE_SIZE

      if (pageJobs.length < LISTING_PAGE_SIZE || (matchCount && jobs.length >= matchCount)) {
        break
      }
    }

    return jobs
  },
})

export const run = async (options = {}) => createLevelshiftScraper().run(options)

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
