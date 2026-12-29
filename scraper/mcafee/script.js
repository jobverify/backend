import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { MCAFEE_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const JOIN_URL = PROVIDER_METADATA.companyCareerPage
export const JOBS_PAGE_URL = PROVIDER_METADATA.jobsPageUrl
export const JOBS_API_URL = PROVIDER_METADATA.jobsApiUrl
export const SEARCH_RESULTS_URL = PROVIDER_METADATA.searchResultsUrl
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export { PROVIDER_METADATA }

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&#x27;|&#8217;/gi, "'")
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim()

const accessStatuses = new Set([401, 403, 406, 407, 423, 429, 451])
const protectedLocation = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const readPublicResponse = async (url, headers, { fetchImpl = fetch, signal } = {}) => {
  signal?.throwIfAborted()
  const response = await fetchImpl(url, { signal, method: 'GET', credentials: 'omit', redirect: 'manual', headers })
  signal?.throwIfAborted()
  if (accessStatuses.has(response.status) || isHttpAccessChallenge(response)
    || response.headers.get('x-vercel-mitigated') === 'challenge' || protectedLocation.test(response.headers.get('location') ?? '')) {
    await disposeResponseBody(response, { signal, bestEffort: true })
    throw firstPartyFailure(SOURCE, 'Public careers access is restricted', {
      status: response.status, requestedUrl: url, failureKind: 'blocked_or_access_denied', upstreamOutage: true,
    })
  }
  return response
}

const defaultFetchPage = async (url, options) => {
  const response = await readPublicResponse(url, {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  }, options)
  const expectedStatus = url === SEARCH_RESULTS_URL ? 404 : 200
  const expected = response.status === expectedStatus && response.url === url
  if (!expected) await disposeResponseBody(response, { signal: options.signal, bestEffort: true })

  return {
    status: response.status,
    url: response.url,
    html: expected ? await response.text() : null,
  }
}

const defaultFetchJson = async (url, options) => {
  const response = await readPublicResponse(url, {
    'User-Agent': USER_AGENT,
    Accept: 'application/json,text/plain,*/*',
    Referer: JOBS_PAGE_URL,
    'X-Requested-With': 'XMLHttpRequest',
  }, options)
  const expected = response.status === 200 && response.url === url
  if (!expected) await disposeResponseBody(response, { signal: options.signal, bestEffort: true })

  return {
    status: response.status,
    url: response.url,
    json: expected ? await response.json() : null,
  }
}

export const hasJoinShellSignal = (html) => {
  const normalized = normalizeWhitespace(html)
  return normalized.includes('Careers At McAfee')
    && normalized.includes('Join our Talent Community')
    && normalized.includes('See jobs by:')
    && normalized.includes('Categories')
    && normalized.includes('Locations')
}

export const hasNonEnumerableSearchShellSignal = (page = {}) => {
  const normalized = normalizeWhitespace(page.html)
  return Number(page.status) === 404
    && normalized.includes('The page you are looking for no longer exists.')
    && normalized.includes('start your job search')
    && normalized.includes('See jobs by:')
    && normalized.includes('Categories')
    && normalized.includes('Locations')
}

export const hasJobsPageSignal = (html) => {
  const normalized = normalizeWhitespace(html)
  return normalized.includes('McAfee, LLC Job Search - Jobs')
    && normalized.includes('Not ready to apply? Stay connected with us')
    && normalized.includes('Jobs Log In')
}

export const isIndiaCountryJob = (job = {}) =>
  String(job?.data?.country ?? '').trim().toLowerCase() === 'india'

export const buildJobDetailUrl = (job = {}) => {
  const slug = String(job?.data?.slug ?? '').trim()
  const language = String(job?.data?.language ?? 'en-us').trim() || 'en-us'
  if (!slug) return null
  return `${JOBS_PAGE_URL}/${slug}?lang=${language}`
}

export const normalizeMcAfeeJob = (job = {}) => {
  const data = job?.data ?? {}
  if (!isIndiaCountryJob(job)) return null

  const title = normalizeWhitespace(data.title)
  const jobId = normalizeWhitespace(data.req_id || data.slug)
  const sourceUrl = buildJobDetailUrl(job)
  const applyUrl = normalizeWhitespace(data.apply_url)
  if (!title || !jobId || !sourceUrl || !applyUrl) return null

  const categories = Array.isArray(data.categories)
    ? data.categories.map((category) => normalizeWhitespace(category?.name)).filter(Boolean)
    : []
  const employmentType = normalizeWhitespace(String(data.employment_type || '').replace(/_/g, ' '))
  const city = normalizeWhitespace(data.city)
  const state = normalizeWhitespace(data.state)
  const shortLocation = normalizeWhitespace(data.short_location || data.full_location || data.location_name)
  const location = [city, 'India'].filter(Boolean).join(', ')
    || shortLocation
    || [city, state, 'India'].filter(Boolean).join(', ')
  const responsibilities = normalizeWhitespace(data.responsibilities)
  const description = normalizeWhitespace(data.description)
  const requiredSkills = Array.isArray(data.tags1)
    ? data.tags1.map((tag) => normalizeWhitespace(tag)).filter(Boolean)
    : []

  return {
    title,
    company: COMPANY,
    department: normalizeWhitespace(data.department) || categories[0] || null,
    location,
    city,
    country: 'India',
    jobId,
    requisitionId: jobId,
    sourceUrl,
    applyUrl,
    employmentType,
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills,
    postingDate: normalizeWhitespace(data.posted_date),
    closingDate: normalizeWhitespace(data.posting_expiry_date),
    jobDescription: [description, responsibilities].filter(Boolean).join('\n\n') || null,
    remoteStatus: requiredSkills.some((tag) => /remote/i.test(tag)) ? 'Remote' : null,
  }
}

export const hasMcAfeeJobsApiSignal = (payload = {}) => {
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : []
  if (jobs.length === 0) return false

  return jobs.every((job) => isIndiaCountryJob(job) && normalizeMcAfeeJob(job))
}

export const createMcAfeeScraper = () => ({
  async run({ fetchPage, fetchJson, fetchImpl, signal } = {}) {
    const publicResponses = []
    const read = async (url, injected, defaultRead) => {
      signal?.throwIfAborted()
      try {
        const page = await (injected ?? defaultRead)(url, { signal, fetchImpl })
        signal?.throwIfAborted()
        publicResponses.push({ requestedUrl: url, finalUrl: page.url, status: page.status })
        return page
      } catch (error) {
        signal?.throwIfAborted()
        const code = injected ? null : error?.code ?? error?.cause?.code
        if (code !== 'UND_ERR_CONNECT_TIMEOUT') throw error
        throw firstPartyFailure(SOURCE, 'Exact public recruiting connection timed out', {
          cause: error, code, transportCode: code, requestedUrl: url, abortRetries: false, upstreamOutage: true,
          failureKind: 'network_or_timeout', sourceScopeComplete: false,
          sourceAudit: {
            source: SOURCE, publicResponses, transportFailure: { requestedUrl: url, code },
            sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null,
          },
        })
      }
    }
    const invalid = (page, url, message) => firstPartyFailure(SOURCE, message, {
      status: page.status, requestedUrl: url, failureKind: 'coverage_gap',
    })

    const joinPage = await read(JOIN_URL, fetchPage, defaultFetchPage)
    if (joinPage.status !== 200 || joinPage.url !== JOIN_URL || !hasJoinShellSignal(joinPage.html)) {
      throw invalid(joinPage, JOIN_URL, 'McAfee join page no longer matches the verified careers shell')
    }

    const jobsPage = await read(JOBS_PAGE_URL, fetchPage, defaultFetchPage)
    if (jobsPage.status !== 200 || jobsPage.url !== JOBS_PAGE_URL || !hasJobsPageSignal(jobsPage.html)) {
      throw invalid(jobsPage, JOBS_PAGE_URL, 'McAfee jobs page no longer matches the verified public search surface')
    }

    const searchPage = await read(SEARCH_RESULTS_URL, fetchPage, defaultFetchPage)
    if (searchPage.url !== SEARCH_RESULTS_URL || !hasNonEnumerableSearchShellSignal(searchPage)) {
      throw invalid(searchPage, SEARCH_RESULTS_URL, 'McAfee legacy search shell changed materially')
    }

    const apiUrl = `${JOBS_API_URL}?country=India&limit=100`
    const jobsApiPage = await read(apiUrl, fetchJson, defaultFetchJson)
    if (jobsApiPage.status !== 200 || jobsApiPage.url !== apiUrl || !hasMcAfeeJobsApiSignal(jobsApiPage.json)) {
      throw invalid(jobsApiPage, apiUrl, 'McAfee public jobs API no longer matches the verified India inventory contract')
    }

    return jobsApiPage.json.jobs
      .map((job) => normalizeMcAfeeJob(job))
      .filter(Boolean)
  },
})

export const run = async (options = {}) => createMcAfeeScraper().run(options)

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
