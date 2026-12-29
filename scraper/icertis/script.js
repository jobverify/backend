import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { fetchJsonWithRetry, fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { collectOracleRequisitionJobs } from '../../scraper-support/utils/oracleRequisitionInventory.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { ICERTIS_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = ICERTIS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY_NAME = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_AT = PROVIDER_METADATA.verifiedOn
export const ATS_PLATFORM = PROVIDER_METADATA.atsPlatform
export const COUNTRY_FILTER = PROVIDER_METADATA.countryFilter
export const PAGINATION_STRATEGY = PROVIDER_METADATA.paginationStrategy
export const EXTRACTION_STRATEGY = PROVIDER_METADATA.extractionStrategy
export const PARSER = PROVIDER_METADATA.parser
export const NORMALIZATION_PROFILE = PROVIDER_METADATA.normalizationProfile
export const COMPANY_DOMAIN = PROVIDER_METADATA.companyDomain
export const OFFICIAL_CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const CANDIDATE_EXPERIENCE_URL = PROVIDER_METADATA.oracleCandidateExperienceUrl
export const WORKSPACE_DOMAIN = PROVIDER_METADATA.workspaceDomain
export const LISTING_API_BASE_URL = PROVIDER_METADATA.listingApiBaseUrl
export const DETAIL_API_BASE_URL = PROVIDER_METADATA.detailApiBaseUrl
export const PUBLIC_JOBS_BASE_URL = PROVIDER_METADATA.publicJobsBaseUrl
export const SITE_NUMBER = PROVIDER_METADATA.siteNumber
export const CANDIDATE_EXPERIENCE_SHELL_SITE_NUMBER =
  PROVIDER_METADATA.candidateExperienceShellSiteNumber
export const DEFAULT_LOCATION = 'India'
export const DEFAULT_LIMIT = 24

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/&ndash;|&#8211;|–/gi, '-')
  .replace(/&mdash;|&#8212;|—/gi, '-')
  .replace(/&amp;/gi, '&')

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = decodeHtmlEntities(value)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value) => normalizeWhitespace(
  String(value ?? '')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/ul|\/ol|hr)\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, ' ')
    .replace(/<p\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '),
)

const normalizeLocation = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null
  if (/^india$/i.test(normalized)) return COUNTRY_FILTER
  return normalized
}

const extractCity = (location) => {
  const normalized = normalizeLocation(location)
  if (!normalized || /^india$/i.test(normalized)) return null
  return normalized.split(',')[0]?.trim() || null
}

const normalizeDate = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return normalized

  const parsed = new Date(normalized)
  if (Number.isNaN(parsed.getTime())) return normalized

  const year = parsed.getUTCFullYear()
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0')
  const day = String(parsed.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const joinDescriptionParts = (...parts) => normalizeWhitespace(
  parts
    .map((part) => stripTags(part))
    .filter(Boolean)
    .join(' '),
)

const getRequisitionList = (payload) => {
  if (Array.isArray(payload?.items)) {
    return payload.items.flatMap((item) => Array.isArray(item?.requisitionList) ? item.requisitionList : [])
  }

  if (Array.isArray(payload?.requisitionList)) {
    return payload.requisitionList
  }

  return []
}

const getRequisitionDetail = (payload) => {
  if (Array.isArray(payload?.items) && payload.items[0]) {
    return payload.items[0]
  }

  return payload || {}
}

const getEmploymentType = (record = {}) =>
  normalizeWhitespace(
    record.JobSchedule
      || record.RequisitionType
      || record.JobType
      || record.WorkerType
      || record.ContractType,
  )

const getEffectiveLocation = (record = {}) => normalizeLocation(
  record.PrimaryLocation
    || record?.secondaryLocations?.[0]?.Name,
)

const normalizeRemoteStatus = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null
  if (/^hybrid/i.test(normalized)) return 'Hybrid'
  if (/^on[\s-]?site/i.test(normalized)) return 'On-site'
  if (/^remote/i.test(normalized)) return 'Remote'
  return normalized
}

const isIndiaJob = (record = {}) => {
  const locations = [{ code: record.PrimaryLocationCountry, name: record.PrimaryLocation }]
  if (Array.isArray(record.secondaryLocations)) locations.push(...record.secondaryLocations.map(location => ({
    code: location?.CountryCode, name: location?.Name || location?.LocationName,
  })))
  return locations.some(location => nativeCountryName(location.code) === 'India' || nativeLocationCountryName(location.name) === 'India')
}

const toListing = (record = {}) => {
  const jobId = normalizeWhitespace(record.Id)
  const location = getEffectiveLocation(record)
  const sourceUrl = jobId ? buildJobDetailUrl(jobId) : null

  return {
    title: normalizeWhitespace(record.Title),
    company: COMPANY_NAME,
    department: normalizeWhitespace(record.JobFunction || record.Department || record.Category || record.JobFamily),
    location,
    city: extractCity(location),
    country: COUNTRY_FILTER,
    jobId,
    requisitionId: jobId,
    sourceUrl,
    applyUrl: sourceUrl,
    employmentType: getEmploymentType(record),
    experienceRequired: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: normalizeDate(record.ExternalPostedStartDate || record.PostedDate),
    closingDate: normalizeDate(record.ExternalPostedEndDate || record.PostingEndDate),
    jobDescription: joinDescriptionParts(record.ShortDescriptionStr),
    remoteStatus: normalizeRemoteStatus(record.WorkplaceType),
    siteNumber: SITE_NUMBER,
  }
}

export const hasOfficialCareersSignal = (html) => {
  const page = String(html ?? '')
  const text = stripTags(page) || ''

  return /<title>\s*Careers at Icertis \| Icertis\s*<\/title>/i.test(page)
    && /href=["']https:\/\/iaaviz\.fa\.ocs\.oraclecloud\.com\/hcmUI\/CandidateExperience\/en\/sites\/Jobs-at-Icertis\/\?["'][^>]*>\s*Explore Open Roles\s*</i.test(page)
    && /href=["']https:\/\/iaaviz\.fa\.ocs\.oraclecloud\.com\/hcmUI\/CandidateExperience\/en\/sites\/Jobs-at-Icertis\/join-talent-community\?["'][^>]*>\s*Join Our Talent Community\s*</i.test(page)
    && text.includes('Careers at Icertis')
}

export const hasOfficialCandidateExperienceSignal = (html) => {
  const page = String(html ?? '')

  return /<meta[^>]+property=["']og:title["'][^>]+content=["']Icertis Careers["']/i.test(page)
    && /<meta[^>]+property=["']og:site_name["'][^>]+content=["']Icertis["']/i.test(page)
    && /<title>\s*Icertis\s*<\/title>/i.test(page)
    && new RegExp(
      `<base[^>]+href=["']/hcmUI/CandidateExperience/en/sites/Jobs-at-Icertis/?["'][^>]+data-apibaseurl=["']https://iaaviz\\.fa\\.ocs\\.oraclecloud\\.com:443["'][^>]+data-sitenumber=["']${CANDIDATE_EXPERIENCE_SHELL_SITE_NUMBER}["']`,
      'i',
    ).test(page)
}

export const buildSearchUrl = ({
  page = 0,
  limit = DEFAULT_LIMIT,
  location = DEFAULT_LOCATION,
} = {}) => {
  const normalizedLimit = Number(limit) || DEFAULT_LIMIT
  const offset = Math.max(0, Number(page) || 0) * normalizedLimit

  return `${LISTING_API_BASE_URL}?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${SITE_NUMBER},limit=${normalizedLimit},offset=${offset},location=${location}`
}

export const buildJobDetailUrl = (jobId) =>
  `${PUBLIC_JOBS_BASE_URL}${normalizeWhitespace(jobId) || ''}`

export const buildJobDetailApiUrl = (jobId) =>
  `${DETAIL_API_BASE_URL}?expand=all&onlyData=true&finder=ById;Id=%22${normalizeWhitespace(jobId) || ''}%22,siteNumber=${SITE_NUMBER}`

export const buildCurrentBoardSearchUrl = ({ page = 0 } = {}) =>
  `${LISTING_API_BASE_URL}?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${CANDIDATE_EXPERIENCE_SHELL_SITE_NUMBER},limit=${DEFAULT_LIMIT},offset=${page * DEFAULT_LIMIT}`

export const buildCurrentBoardDetailUrl = (jobId) =>
  `${DETAIL_API_BASE_URL}?expand=all&onlyData=true&finder=ById;Id=%22${jobId}%22,siteNumber=${CANDIDATE_EXPERIENCE_SHELL_SITE_NUMBER}`

export const extractSearchResults = (payload) => getRequisitionList(payload)
  .filter((record) => isIndiaJob(record))
  .map((record) => toListing(record))
  .filter((job) => job.title && job.jobId && job.sourceUrl)

export const extractPaginationSummary = (payload, { page = 0 } = {}) => {
  const listingSummary = payload?.items?.[0] || {}
  const pageSize = Number(listingSummary.Limit) || DEFAULT_LIMIT
  const totalCount = Number(listingSummary.TotalJobsCount) || 0
  const nextOffset = (Math.max(0, Number(page) || 0) + 1) * pageSize

  return {
    hasNext: nextOffset < totalCount,
    pageSize,
    nextOffset,
    totalCount,
  }
}

export const extractJobDetail = (payload, listing = {}) => {
  const detail = getRequisitionDetail(payload)
  const location = getEffectiveLocation(detail) || listing.location || null
  const jobId = normalizeWhitespace(detail.Id) || listing.jobId || null
  const sourceUrl = listing.sourceUrl || buildJobDetailUrl(jobId)

  return {
    title: normalizeWhitespace(detail.Title) || listing.title || null,
    company: COMPANY_NAME,
    department: normalizeWhitespace(detail.JobFunction || detail.Department || detail.Category || detail.JobFamily)
      || listing.department
      || null,
    location,
    city: extractCity(location) || listing.city || null,
    country: COUNTRY_FILTER,
    jobId,
    requisitionId: jobId || listing.requisitionId || null,
    sourceUrl,
    applyUrl: sourceUrl,
    employmentType: getEmploymentType(detail) || listing.employmentType || null,
    experienceRequired: null,
    minimumQualification: stripTags(detail.ExternalQualificationsStr || detail.StudyLevel)
      || listing.minimumQualification
      || null,
    preferredQualification: null,
    requiredSkills: Array.isArray(detail.skills)
      ? detail.skills
        .map((skill) => normalizeWhitespace(skill?.Skill))
        .filter(Boolean)
      : listing.requiredSkills || [],
    postingDate: normalizeDate(detail.ExternalPostedStartDate || detail.PostedDate) || listing.postingDate || null,
    closingDate: normalizeDate(detail.ExternalPostedEndDate || detail.PostingEndDate) || listing.closingDate || null,
    jobDescription: joinDescriptionParts(
      detail.ExternalDescriptionStr,
      detail.ShortDescriptionStr,
      detail.ExternalResponsibilitiesStr,
    ) || listing.jobDescription || null,
    remoteStatus: normalizeRemoteStatus(detail.WorkplaceType) || listing.remoteStatus || null,
    siteNumber: SITE_NUMBER,
  }
}

const defaultFetchText = (url) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE,
  timeoutMs: 20000,
})

const defaultFetchJson = (url) => fetchJsonWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'application/json,text/plain,*/*',
  },
  label: SOURCE,
  timeoutMs: 30000,
})

export const createIcertisScraper = ({
  maxPages = Number.POSITIVE_INFINITY,
  maxJobs = null,
  fetchText = defaultFetchText,
  fetchJson = defaultFetchJson,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run() {
    const careersHtml = await fetchText(OFFICIAL_CAREERS_URL)
    if (!hasOfficialCareersSignal(careersHtml)) {
      throw new Error('Icertis verified Icertis careers page no longer matches the known first-party surface')
    }

    const candidateExperienceHtml = await fetchText(CANDIDATE_EXPERIENCE_URL)
    if (!hasOfficialCandidateExperienceSignal(candidateExperienceHtml)) {
      throw new Error('Icertis verified Oracle candidate experience page no longer matches the known public shell')
    }

    const jobs = []
    const seenJobIds = new Set()

    for (let page = 0; page < maxPages; page += 1) {
      const payload = await fetchJson(buildSearchUrl({ page }))
      const pageJobs = extractSearchResults(payload)
      const summary = extractPaginationSummary(payload, { page })

      for (const listing of pageJobs) {
        if (seenJobIds.has(listing.jobId)) continue
        seenJobIds.add(listing.jobId)

        const detailPayload = await fetchJson(buildJobDetailApiUrl(listing.jobId))
        const detail = extractJobDetail(detailPayload, listing)

        jobs.push({
          ...detail,
          source: SOURCE,
          link: detail.applyUrl || detail.sourceUrl,
          companyDomain: COMPANY_DOMAIN,
          companyCareerPage: OFFICIAL_CAREERS_URL,
          atsPlatform: ATS_PLATFORM,
          scrapedAt: now(),
        })

        if (maxJobs && jobs.length >= maxJobs) {
          return jobs
        }
      }

      if (!summary.hasNext) break
    }

    return jobs
  },
})

async function runCurrentBoard(options) {
  const nativeStop = new AbortController()
  const signal = options.signal ? AbortSignal.any([options.signal, nativeStop.signal]) : nativeStop.signal
  const listingUrls = new Set(), detailUrls = new Set(), observed = new Map()
  const reader = createCurrentNativeReader({ ...options, signal }, { source: SOURCE,
    admitted: [[OFFICIAL_CAREERS_URL, 'html'], [CANDIDATE_EXPERIENCE_URL, 'html']],
    learnedURL: (url, kind) => kind === 'json' && (listingUrls.has(url) || detailUrls.has(url)),
  })
  const scope = () => ({ source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: observed.size,
    observedVacancyCount: observed.size, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null,
    lifecycleCleanupAllowed: false, transport: reader.stats() })
  const requireCurrent = (condition, message) => {
    if (!condition) throw Object.assign(new Error(`Icertis current Oracle board: ${message}`), {
      failureKind: 'upstream_contract_changed', softFailure: true, abortRetries: true,
    })
  }
  const verifyPublisher = async () => {
    const { body: corporate } = await reader.read(OFFICIAL_CAREERS_URL)
    const visible = readVisibleNativeDocument(corporate, { strict: true })
    const handoffs = visible.nodes(node => node.tag === 'a' && visible.text(node) === 'Explore Open Roles')
    requireCurrent(hasOfficialCareersSignal(corporate) && handoffs.length > 0
      && handoffs.every(node => node.attrs.href === CANDIDATE_EXPERIENCE_URL), 'active employer declaration changed')
    const { body: shell } = await reader.read(CANDIDATE_EXPERIENCE_URL)
    const document = readNativeDocument(shell)
    const bases = document.nodes(node => node.tag === 'base' && !node.inert)
    requireCurrent(hasOfficialCandidateExperienceSignal(shell) && bases.length === 1
      && bases[0].attrs['data-sitenumber'] === CANDIDATE_EXPERIENCE_SHELL_SITE_NUMBER
      && bases[0].attrs['data-apibaseurl'] === `https://${WORKSPACE_DOMAIN}:443`, 'active native Oracle tenant changed')
  }
  const fetchJson = async url => {
    reader.allow(url, 'json')
    let page
    try {
      page = await reader.read(url)
    } catch (error) {
      if ([401, 403, 429, 451].includes(error.httpStatus) || error.failureKind === 'blocked_or_access_denied') nativeStop.abort(error)
      throw error
    }
    const payload = JSON.parse(page.body)
    if (listingUrls.has(url)) {
      const inventory = payload?.items?.[0]
      requireCurrent(inventory?.SiteNumber === CANDIDATE_EXPERIENCE_SHELL_SITE_NUMBER && Array.isArray(inventory.requisitionList)
        && payload.hasMore === false && ['Location', 'LocationId', 'Keyword', 'SelectedLocationsFacet', 'SelectedWorkLocationsFacet',
          'WorkLocationCountryCode', 'OrganizationId'].every(field => inventory[field] == null), 'native index is filtered or belongs to another site')
      for (const record of inventory.requisitionList) {
        if (!/^\d{1,32}$/.test(String(record?.Id ?? ''))) continue
        detailUrls.add(buildCurrentBoardDetailUrl(record.Id))
        observed.set(String(record.Id), record)
      }
    }
    return payload
  }
  try {
    await verifyPublisher()
    const jobs = await collectOracleRequisitionJobs({ source: SOURCE, siteNumber: CANDIDATE_EXPERIENCE_SHELL_SITE_NUMBER,
      buildSearchUrl: page => {
        const url = buildCurrentBoardSearchUrl(page)
        listingUrls.add(url)
        return url
      },
      buildJobDetailApiUrl: buildCurrentBoardDetailUrl, extractSearchResults, extractJobDetail, fetchJson,
      maxPages: options.maxPages, maxJobs: options.maxJobs || null, signal })
    await verifyPublisher()
    const evidence = readInventoryEvidence(jobs)
    const countryComplete = Number.isSafeInteger(evidence.indiaFacetCount)
      && [...observed.values()].every(row => Array.isArray(row.secondaryLocations))
    const detailsComplete = jobs.every(job => job.sourceDetailComplete)
    const complete = countryComplete && detailsComplete
    for (const job of jobs) Object.assign(job, { siteNumber: CANDIDATE_EXPERIENCE_SHELL_SITE_NUMBER,
      sourceScopeComplete: false, sourceCompanyWideScopeComplete: false, lifecycleCleanupAllowed: false })
    const audit = scope()
    attachSourceObservationEvidence(jobs, audit)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    attachInventoryEvidence(jobs, { ...evidence, listingComplete: complete, lifecycleCleanupAllowed: false,
      status: complete ? (evidence.reportedTotal === 0 ? 'verified-empty' : 'complete-inventory') : 'coverage-gap',
      indiaFacetCount: complete ? evidence.indiaFacetCount : null,
      reason: complete ? 'current-publisher-and-unfiltered-native-board-reconciled' : detailsComplete
        ? 'native-roster-or-country-scope-unreconciled' : 'native-role-details-unreconciled' })
    return jobs
  } catch (error) {
    if (!options.signal?.aborted && error && typeof error === 'object' && Object.isExtensible(error)) error.nativeCollectionEvidence = scope()
    throw error
  } finally {
    reader.close()
  }
}

export const run = async (options = {}) => options.fetchText || options.fetchJson
  ? createIcertisScraper(options).run()
  : runCurrentBoard(options)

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
