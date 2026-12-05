import path from 'node:path'
import { fileURLToPath } from 'node:url'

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

const normalizeJob = (hit, detailPayload, now) => {
  const summary = hit?._source ?? {}
  const detail = detailPayload?.results ?? {}
  if (detailPayload?.status !== 1 || !Number.isSafeInteger(summary.job) || summary.job <= 0
    || detail.id !== summary.job || normalizeWhitespace(detail.title) !== normalizeWhitespace(summary.title)) {
    throw new Error('NeST Digital native detail status or identity changed')
  }
  const requisitionId = normalizeWhitespace(detail.id ?? summary.job)
  const title = normalizeWhitespace(detail.title ?? summary.title)
  const country = nativeLocationCountry(detail.location)
  const location = normalizeLocation(detail.location, summary.location, country)
  const applyUrl = pickCareerPageApplyUrl(detail.job_board_urls, requisitionId)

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
    sourceUrl: applyUrl,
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
    sourceCountryScopeUnresolved: country === null,
    sourceScopeComplete: false,
    sourceListingComplete: false,
    lifecycleCleanupAllowed: false,
    source: SOURCE,
    link: applyUrl,
    scrapedAt: now(),
  }
}

export const createNestDigitalScraper = ({
  pageSize = DEFAULT_PAGE_SIZE,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({
    fetchText: suppliedFetchText = defaultFetchText,
    fetchJson: suppliedFetchJson = defaultFetchJson,
    signal,
    onNativeAudit,
  } = {}) {
    signal?.throwIfAborted()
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
    const safePageSize = normalizePageSize(pageSize)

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

    signal?.throwIfAborted()
    const metadataFreeControl = suppliedFetchText !== defaultFetchText || suppliedFetchJson !== defaultFetchJson
    const audit = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: normalizedJobs.length,
      observedVacancyCount: normalizedJobs.length, sourceScopeComplete: false, companyGlobalTotal: null,
      companyIndiaTotal: null, lifecycleCleanupAllowed: false, metadataFreeControl,
      unknownCountryObservations: normalizedJobs.filter((job) => job.sourceCountryScopeUnresolved).length,
      countryVerifiedIndiaObservations: normalizedJobs.filter((job) => job.country === 'India').length,
      nativeSearchModels, records: normalizedJobs.map((job) => ({ jobId: job.jobId, title: job.title,
        country: job.country, sourceCountryScopeUnresolved: job.sourceCountryScopeUnresolved,
        originalNativeRecord: job.sourceNativeRecord, originalListingRecord: job.sourceNativeListingRecord })) }
    attachSourceObservationEvidence(normalizedJobs, audit)
    Object.defineProperty(normalizedJobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    try {
      await onNativeAudit?.(structuredClone(audit))
    } finally {
      signal?.throwIfAborted()
    }
    return attachInventoryEvidence(normalizedJobs, { status: 'coverage-gap', surface: CAREERS_URL,
      firstParty: !metadataFreeControl, listingComplete: false, lifecycleCleanupAllowed: false,
      pagesFetched: nativeSearchModels.length, reportedTotal: null, indiaFacetCount: null,
      reason: 'native-role-country-required;company-scope-and-complete-inventory-unqualified' })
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
