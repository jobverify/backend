import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'nestdigital'
export const COMPANY = 'NeST Digital'
export const CAREERS_URL = 'https://nestdigital.com/career/'
export const JOBS_HOST_URL = 'https://careers.nestdigital.com/'
export const ZAPPYHIRE_API_ORIGIN = 'https://nestdigital.zappyhire-multitenant-be-prod.zappyhire.com'
export const CONFIG_URL = `${ZAPPYHIRE_API_ORIGIN}/api/careers/configurations/`
export const FILTER_PARAMS_URL = `${ZAPPYHIRE_API_ORIGIN}/api/careers/filter-params/`
export const DEFAULT_PAGE_SIZE = 100

const CURRENT_CLIENT = 'main.f94e024399ba5120.js'
const CURRENT_CLIENT_SHA256 = 'cde6ea526a0c6fd389b2f05ad63e2510c36df7679143635bf8186ad6a75c8348'
const CONTACT_URL = 'https://nestdigital.com/contact/'
const INDIA_WORKSITES = new Map([
  ['bangalore-karnataka', ['Bangalore, Karnataka', 'https://bengaluruurban.nic.in/en/history/']],
  ['kochi-kerala', ['Kochi, Kerala', CONTACT_URL]],
  ['kochi ntp-kerala', ['Kochi NTP, Kerala', CONTACT_URL]],
  ['trivandrum-kerala', ['Trivandrum, Kerala', 'https://trivandrum.nic.in/en/about-district/']],
  ['coimbatore-tamil nadu', ['Coimbatore, Tamil Nadu', 'https://coimbatore.nic.in/']],
  ['hyderabad-telangana', ['Hyderabad, Telangana', 'https://hyderabad.telangana.gov.in/']],
  ['pune-maharashtra', ['Pune, Maharashtra', 'https://pune.gov.in/en/about-pune/']],
  ['new delhi-delhi', ['New Delhi, Delhi', 'https://dmnewdelhi.delhi.gov.in/']],
])

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) =>
  String(value ?? '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || null

const stripTags = (value) => normalizeWhitespace(String(value ?? '').replace(/<[^>]+>/g, ' '))

const titleCase = (value) => normalizeWhitespace(value)
  ?.toLowerCase()
  .split(' ')
  .filter(Boolean)
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(' ') || null

const defaultFetchText = (url, { signal } = {}) => fetch(url, {
  signal,
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  redirect: 'follow',
}).then(async (response) => {
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`)
  }

  return response.text()
})

const defaultFetchJson = (url, { signal } = {}) => fetch(url, {
  signal,
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'application/json,text/plain,*/*',
  },
  redirect: 'follow',
}).then(async (response) => {
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`)
  }

  return response.json()
})

const normalizePageNumber = (value) => {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
}

const normalizePageSize = (value) => {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_PAGE_SIZE
}

export const buildJobsApiUrl = ({
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE,
} = {}) => `${ZAPPYHIRE_API_ORIGIN}/api/jobs/jobsearch/?page=${normalizePageNumber(page)}&page_size=${normalizePageSize(pageSize)}`

export const buildJobDetailUrl = (jobId) =>
  `${ZAPPYHIRE_API_ORIGIN}/api/careers/jobs/${encodeURIComponent(String(jobId ?? ''))}/`

export const hasOfficialCareersSignal = (html = '') => {
  const page = String(html ?? '')
  const text = stripTags(page) || ''

  return /Give Wings to your\s*dreams at NeST Digital!/i.test(text)
    && /EXPLORE NOW/i.test(text)
    && /careers\.nestdigital\.com/i.test(page)
    && /Latest Jobs/i.test(text)
}

export const hasZappyhireConfigSignal = (payload = {}) => {
  const results = payload?.results ?? {}
  const filters = Array.isArray(results.career_filters) ? results.career_filters : []

  return payload?.status === 1
    && results.name === 'NeST Digital'
    && results.career_text_heading === 'Next is Digital. Next is NeST'
    && results.website === 'https://www.nestdigital.com/'
    && filters.some((filter) => filter?.slug === 'departments' && filter?.filter === true)
    && filters.some((filter) => filter?.slug === 'job_types' && filter?.filter === true)
    && filters.some((filter) => filter?.slug === 'locations' && filter?.filter === true)
}

export const hasZappyhireFilterParamsSignal = (payload = {}) => {
  const results = payload?.results ?? {}
  const locations = Array.isArray(results.locations) ? results.locations : []
  const departments = Array.isArray(results.departments) ? results.departments : []
  const jobTypes = Array.isArray(results.job_types) ? results.job_types : []

  return payload?.status === 1
    && locations.includes('Bangalore')
    && locations.includes('Kochi Ntp')
    && departments.includes('General')
    && jobTypes.some((jobType) => jobType?.value === 'full_time' && jobType?.label === 'Full Time')
}

const hasValidJobSearchPayloadShape = (payload = {}) =>
  payload?.status === 1
  && Number.isFinite(Number(payload?.results?.total?.value ?? 0))
  && Array.isArray(payload?.results?.hits)

export const extractJobHits = (payload = {}) => {
  if (!hasValidJobSearchPayloadShape(payload)) {
    throw new Error('NeST Digital verified jobs API changed materially')
  }

  return payload.results.hits
}

const nativeCountryCode = (location) => typeof location?.country_code === 'string'
  && /^[A-Z]{2}$/.test(location.country_code) ? location.country_code : null
const nativeIndiaLabel = (location) => (location?.country_code == null || location.country_code === '')
  && typeof location?.city === 'string' && /^(?:pan\s+)?india$/i.test(location.city.trim())

const nativeLocationCountry = (locations) => {
  if (!Array.isArray(locations) || locations.length === 0) return null
  const hasIndia = locations.some((location) => nativeCountryCode(location) === 'IN' || nativeIndiaLabel(location))
  if (hasIndia) return 'India'
  const codes = locations.map(nativeCountryCode)
  return codes.every((value) => /^[A-Z]{2}$/.test(value || '')) && new Set(codes).size === 1 ? codes[0] : null
}

const currentWorksite = (locations) => {
  if (!Array.isArray(locations) || locations.length !== 1) return null
  const [native] = locations
  const authoredWorksite = typeof native?.city === 'string' ? native.city.trim() : ''
  if (/[/<>,;]/.test(authoredWorksite)) return null
  const known = INDIA_WORKSITES.get(authoredWorksite.toLowerCase())
  const nativeCode = nativeCountryCode(native)
  if (known) {
    if (native?.country_code != null && native.country_code !== '' && nativeCode !== 'IN') return null
    const [location, corroborationUrl] = known
    return { country: 'India', location: `${location}, India`, authoredWorksite, corroborationUrl }
  }
  const country = nativeLocationCountry(locations)
  return country ? { country, location: normalizeLocation(locations, null, country), authoredWorksite } : null
}

const normalizeLocation = (locations = [], fallbackValue = null, country = null) => {
  const selected = country === 'India' && Array.isArray(locations)
    ? locations.find((location) => nativeCountryCode(location) === 'IN' || nativeIndiaLabel(location)) : locations?.[0]
  const rawLocation = normalizeWhitespace(selected?.city || fallbackValue)
  if (!rawLocation) return country === 'India' ? 'India' : null
  if (country !== 'India') return rawLocation

  if (/^(?:pan\s+)?india$/i.test(rawLocation)) {
    return 'India'
  }

  const [cityPart, statePart] = rawLocation.split('-').map((part) => titleCase(part))
  if (cityPart && statePart) {
    return `${cityPart}, ${statePart}, India`
  }

  return `${titleCase(rawLocation)}, India`
}

const deriveCity = (location) => {
  const normalized = normalizeWhitespace(location)
  if (!normalized || normalized === 'India') return null

  const [firstPart] = normalized.split(',').map((part) => part.trim()).filter(Boolean)
  return normalizeCity(firstPart || normalized)
}

const normalizeEmploymentType = (value) => normalizeWhitespace(value) || null

const normalizeExperienceRequired = (minExperience, maxExperience) => {
  const min = Number(minExperience)
  const max = Number(maxExperience)

  if (Number.isFinite(min) && Number.isFinite(max) && max >= min) {
    return `${min}-${max} years`
  }

  if (Number.isFinite(min)) {
    return `${min}+ years`
  }

  return null
}

const normalizeSkills = (skills = []) =>
  Array.isArray(skills)
    ? [...new Set(skills.map((skill) => normalizeWhitespace(skill)).filter(Boolean))]
    : []

const pickCareerPageApplyUrl = (jobBoardUrls = [], jobId) => {
  const preferredUrl = jobBoardUrls.find((item) => item?.name === 'Career Page' && normalizeWhitespace(item?.url))
    ?.url

  return normalizeWhitespace(preferredUrl)
    || `${JOBS_HOST_URL}apply/?job=${encodeURIComponent(String(jobId ?? ''))}&source=1`
}

const readDeclaredApplyUrl = (jobBoardUrls, jobId) => {
  if (!Array.isArray(jobBoardUrls)) return null
  const careerEntries = jobBoardUrls.filter((item) => item?.name === 'Career Page')
  if (careerEntries.length !== 1) return null
  const href = careerEntries[0].url
  if (typeof href !== 'string' || !URL.canParse(href)) return null
  const url = new URL(href)
  return url.origin === new URL(JOBS_HOST_URL).origin && url.pathname === '/apply/'
    && !url.username && !url.password && !url.hash && url.searchParams.size === 2
    && url.searchParams.get('job') === jobId && url.searchParams.get('source') === '1'
    && href === url.href ? href : null
}

const normalizeJob = (hit, detailPayload, now, current = false) => {
  const summary = hit?._source ?? {}
  const detail = detailPayload?.results ?? {}
  if (detailPayload?.status !== 1 || !Number.isSafeInteger(summary.job) || summary.job <= 0
    || detail.id !== summary.job || normalizeWhitespace(detail.title) !== normalizeWhitespace(summary.title)) {
    throw new Error('NeST Digital native detail status or identity changed')
  }
  const requisitionId = normalizeWhitespace(detail.id ?? summary.job)
  const title = normalizeWhitespace(detail.title ?? summary.title)
  const worksite = current ? currentWorksite(detail.location) : null
  const country = current ? worksite?.country ?? null : nativeLocationCountry(detail.location)
  const location = worksite?.location ?? normalizeLocation(detail.location, summary.location, country)
  const applyUrl = current ? readDeclaredApplyUrl(detail.job_board_urls, requisitionId)
    : pickCareerPageApplyUrl(detail.job_board_urls, requisitionId)

  if (!title || !requisitionId) {
    return null
  }

  return {
    title,
    company: COMPANY,
    department: normalizeWhitespace(detail.department ?? summary.department),
    location,
    city: country ? deriveCity(location) : null,
    country,
    jobId: `${SOURCE}-${requisitionId}`,
    requisitionId: String(requisitionId),
    sourceUrl: current && applyUrl ? buildJobDetailUrl(detail.id) : applyUrl,
    applyUrl,
    employmentType: normalizeEmploymentType(detail.job_type ?? summary.job_type),
    experienceRequired: normalizeExperienceRequired(detail.experience, detail.max_experience),
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: normalizeSkills(detail.skills),
    postingDate: normalizeWhitespace(detail.job_publish_date)
      || (Number.isFinite(Number(hit?.sort?.[0])) ? new Date(Number(hit.sort[0])).toISOString() : null),
    closingDate: null,
    jobDescription: stripTags(detail.description),
    sourceNativeRecord: structuredClone(detail),
    sourceNativeListingRecord: structuredClone(summary),
    ...(current ? { sourceNativeDetailUrl: buildJobDetailUrl(detail.id), sourceWorksiteEvidence: worksite } : {}),
    sourceCountryScopeUnresolved: country === null,
    sourceScopeComplete: false,
    sourceListingComplete: false,
    lifecycleCleanupAllowed: false,
    source: SOURCE,
    link: applyUrl,
    scrapedAt: now(),
  }
}

const currentPublicationError = (message) => new Error(`NeST Digital current public recruitment changed: ${message}`)

const readCurrentBoard = async (transport, allowed) => {
  const careers = await transport.fetchText(CAREERS_URL)
  const document = readNativeDocument(careers)
  if (!hasOfficialCareersSignal(careers) || document.nodes((node) => node.tag === 'base').length
    || !document.nodes((node) => node.tag === 'a' && node.attrs.href === JOBS_HOST_URL
      && /^(?:EXPLORE NOW|View (?:All )?Jobs)$/i.test(document.text(node))).length) {
    throw currentPublicationError('official careers link no longer declares the verified public board')
  }

  allowed.add(JOBS_HOST_URL)
  const portal = await transport.fetchText(JOBS_HOST_URL)
  const board = readNativeDocument(portal)
  const bases = board.nodes((node) => node.tag === 'base')
  const scripts = board.nodes((node) => node.tag === 'script' && node.attrs.type === 'module'
    && /^main\.[a-f0-9]+\.js$/.test(node.attrs.src || ''))
  if (!isDeepStrictEqual(activeHead(portal).titles, ['Nest Digital Careers'])
    || bases.length > 1 || bases.length === 1 && bases[0].attrs.href !== '/'
    || scripts.length !== 1 || scripts[0].attrs.src !== CURRENT_CLIENT) {
    throw currentPublicationError('public board no longer declares the reviewed client')
  }

  const clientUrl = new URL(CURRENT_CLIENT, JOBS_HOST_URL).href
  allowed.add(clientUrl)
  const client = await transport.fetchScript(clientUrl)
  if (createHash('sha256').update(client).digest('hex') !== CURRENT_CLIENT_SHA256
    || !client.includes('const Ke_endpoint="zappyhire-multitenant-be-prod.zappyhire.com/"')
    || !client.includes('loadConfig(){let e="nestdigital",i=`https://${e}.${Ke_endpoint}api/careers/configurations/`')
    || !client.includes('api/careers/filter-params/') || !client.includes('api/jobs/jobsearch/')
    || !client.includes('api/careers/jobs/${e}/${i}')) {
    throw currentPublicationError('reviewed client no longer declares the exact anonymous recruitment reads')
  }

  allowed.add(CONFIG_URL)
  if (!hasZappyhireConfigSignal(await transport.fetchJson(CONFIG_URL))) {
    throw currentPublicationError('tenant configuration no longer identifies NeST Digital')
  }
  allowed.add(FILTER_PARAMS_URL)
  if (!hasZappyhireFilterParamsSignal(await transport.fetchJson(FILTER_PARAMS_URL))) {
    throw currentPublicationError('tenant career filters changed')
  }
}

const readCurrentIndex = async (transport, allowed, pageSize) => {
  const hits = [], models = [], ids = new Set()
  let total
  for (let page = 1; ; page += 1) {
    const url = buildJobsApiUrl({ page, pageSize })
    allowed.add(url)
    const payload = await transport.fetchJson(url)
    const pageHits = extractJobHits(payload)
    const { value, relation } = payload.results.total ?? {}
    total ??= value
    if (!Number.isSafeInteger(value) || value < 0 || relation !== 'eq' || value !== total
      || pageHits.length !== Math.min(pageSize, total - hits.length)) {
      throw currentPublicationError('public index has inconsistent totals or page boundaries')
    }
    for (const hit of pageHits) {
      const summary = hit?._source
      if (summary?.client !== SOURCE || !Number.isSafeInteger(summary.job) || summary.job <= 0
        || !normalizeWhitespace(summary.title) || ids.has(summary.job)) {
        throw currentPublicationError('public index has a duplicate or unbound role identity')
      }
      ids.add(summary.job)
    }
    models.push(payload)
    hits.push(...pageHits)
    if (hits.length === total) return { hits, models, total }
  }
}

const runCurrentPublication = async ({ fetchImpl, requestIntervalMs, signal, pageSize, now }) => {
  const allowed = new Set([CAREERS_URL])
  const transport = createBoundedPublicCareerTransport({ source: COMPANY, fetchImpl, requestIntervalMs, signal,
    allowedURL: (url, method, body) => method === 'GET' && body == null && allowed.has(url) })
  try {
    await readCurrentBoard(transport, allowed)
    const opening = await readCurrentIndex(transport, allowed, pageSize)
    const jobs = []
    for (const hit of opening.hits) {
      const detailUrl = buildJobDetailUrl(hit._source.job)
      allowed.add(detailUrl)
      jobs.push(normalizeJob(hit, await transport.fetchJson(detailUrl), now, true))
    }
    const closing = await readCurrentIndex(transport, allowed, pageSize)
    if (closing.total !== opening.total || !isDeepStrictEqual(opening.hits, closing.hits)) {
      throw currentPublicationError('opening and closing published role records differ')
    }
    return { jobs, opening, closing }
  } finally {
    transport.close()
  }
}

const finalizeObservation = async ({ normalizedJobs, nativeSearchModels, signal, onNativeAudit, current }) => {
  signal?.throwIfAborted()
  const audit = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: normalizedJobs.length,
    observedVacancyCount: normalizedJobs.length, sourceScopeComplete: false, companyGlobalTotal: null,
    companyIndiaTotal: null, lifecycleCleanupAllowed: false, metadataFreeControl: !current,
    ...(current ? { configuredIndexTotal: current.opening.total, configuredIndexMatched: true,
      closingSearchModels: current.closing.models } : {}),
    unknownCountryObservations: normalizedJobs.filter((job) => job.sourceCountryScopeUnresolved).length,
    countryVerifiedIndiaObservations: normalizedJobs.filter((job) => job.country === 'India').length,
    nativeSearchModels, records: normalizedJobs.map((job) => ({ jobId: job.jobId, title: job.title,
      country: job.country, sourceCountryScopeUnresolved: job.sourceCountryScopeUnresolved,
      ...(current ? { sourceNativeDetailUrl: job.sourceNativeDetailUrl, sourceWorksiteEvidence: job.sourceWorksiteEvidence,
        declaredApplicationUrl: job.applyUrl } : {}),
      originalNativeRecord: job.sourceNativeRecord, originalListingRecord: job.sourceNativeListingRecord })) }
  attachSourceObservationEvidence(normalizedJobs, audit)
  Object.defineProperty(normalizedJobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
  try {
    await onNativeAudit?.(structuredClone(audit))
  } finally {
    signal?.throwIfAborted()
  }
  return attachInventoryEvidence(normalizedJobs, { status: 'coverage-gap', surface: CAREERS_URL,
    firstParty: Boolean(current), listingComplete: false, lifecycleCleanupAllowed: false,
    pagesFetched: nativeSearchModels.length, reportedTotal: current?.opening.total, indiaFacetCount: null,
    reason: current ? 'matched-configured-index-and-role-owned-worksites;company-and-unresolved-worksite-scope-unknown'
      : 'native-role-country-required;company-scope-and-complete-inventory-unqualified' })
}

export const createNestDigitalScraper = ({
  pageSize = DEFAULT_PAGE_SIZE,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({
    fetchText: suppliedFetchText = defaultFetchText,
    fetchJson: suppliedFetchJson = defaultFetchJson,
    fetchImpl,
    requestIntervalMs,
    signal,
    onNativeAudit,
  } = {}) {
    signal?.throwIfAborted()
    const safePageSize = normalizePageSize(pageSize)
    if (fetchImpl || suppliedFetchText === defaultFetchText && suppliedFetchJson === defaultFetchJson) {
      const current = await runCurrentPublication({ fetchImpl, requestIntervalMs, signal, pageSize: safePageSize, now })
      return finalizeObservation({ normalizedJobs: current.jobs, nativeSearchModels: current.opening.models,
        signal, onNativeAudit, current })
    }
    const request = async (fetcher, url) => {
      signal?.throwIfAborted()
      const requestSignal = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(20000)])
      const value = await fetcher(url, { signal: requestSignal })
      signal?.throwIfAborted()
      return value
    }
    const fetchText = url => request(suppliedFetchText, url)
    const fetchJson = url => request(suppliedFetchJson, url)
    const careersHtml = await fetchText(CAREERS_URL)
    if (!hasOfficialCareersSignal(careersHtml)) {
      throw new Error('NeST Digital careers page no longer matches the verified official public careers surface')
    }

    const configPayload = await fetchJson(CONFIG_URL)
    if (!hasZappyhireConfigSignal(configPayload)) {
      throw new Error('NeST Digital verified configuration changed materially')
    }

    const filterParamsPayload = await fetchJson(FILTER_PARAMS_URL)
    if (!hasZappyhireFilterParamsSignal(filterParamsPayload)) {
      throw new Error('NeST Digital verified filter params changed materially')
    }

    const normalizedJobs = [], nativeSearchModels = []

    for (let page = 1; ; page += 1) {
      const payload = await fetchJson(buildJobsApiUrl({ page, pageSize: safePageSize }))
      nativeSearchModels.push(structuredClone(payload))
      const hits = extractJobHits(payload)
      const totalHits = Number(payload?.results?.total?.value ?? 0)

      if (page === 1 && totalHits > 0 && hits.length === 0) {
        throw new Error('NeST Digital verified jobs API changed materially: positive totals no longer produce first-page hits')
      }

      for (let start = 0; start < hits.length; start += 3) {
        signal?.throwIfAborted()
        const batch = await Promise.all(hits.slice(start, start + 3).map(async hit => {
          const jobId = hit?._source?.job
          if (!jobId) return null

          const detailPayload = await fetchJson(buildJobDetailUrl(jobId))
          return normalizeJob(hit, detailPayload, now)
        }))
        normalizedJobs.push(...batch.filter(Boolean))
      }

      const totalPages = Math.max(1, Math.ceil(totalHits / safePageSize))
      if (page >= totalPages || hits.length === 0) {
        break
      }
    }

    if (normalizedJobs.length === 0) {
      throw new Error('NeST Digital verified jobs API changed materially: no India jobs normalized from current search results')
    }

    return finalizeObservation({ normalizedJobs, nativeSearchModels, signal, onNativeAudit })
  },
})

export const run = async (options = {}) => createNestDigitalScraper(options).run(options)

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
