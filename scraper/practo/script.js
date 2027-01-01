import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { PRACTO_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = PRACTO_CATALOG.source
export const COMPANY = PRACTO_CATALOG.companyName
export const OFFICIAL_BRAND_NAME = PRACTO_CATALOG.officialBrandName
export const VERIFIED_ON = PRACTO_CATALOG.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PRACTO_CATALOG.verifiedSurfaceSummary
export const OFFICIAL_CAREERS_URL = PRACTO_CATALOG.companyCareerPage
export const SEARCH_API_URL = PRACTO_CATALOG.officialSearchApiUrl
export const DETAIL_API_URL = 'https://public.zwayam.com/jobs-service/v1/jobs/careersite'
export const ZWAYAM_COMPANY_ID = PRACTO_CATALOG.zwayamCompanyId
export const ZWAYAM_DETAIL_COMPANY_ID = PRACTO_CATALOG.zwayamDetailCompanyId

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const CAREERS_HOST = new URL(OFFICIAL_CAREERS_URL).hostname
const DEFAULT_PAGE_SIZE = 9
const DEFAULT_MAX_PAGES = 10
const DEFAULT_MAX_JOBS = 100
const check = (condition, message) => nativeContract(condition, 'Practo Zwayam: ' + message)

const normalizeWhitespace = (value) => {
  const normalized = String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&quot;|&ldquo;|&rdquo;|&#8220;|&#8221;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/&ndash;|&#8211;|&mdash;|&#8212;/gi, '-')
  .replace(/&amp;/gi, '&')

const stripTags = (value) => normalizeWhitespace(
  decodeHtmlEntities(value)
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, ' ')
    .replace(/<p\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '),
)

const splitCsv = (value) => normalizeWhitespace(value)
  ?.split(',')
  .map((part) => normalizeWhitespace(part))
  .filter(Boolean) || []

const uniqueStrings = (values = []) => [...new Set(values.map((value) => normalizeWhitespace(value)).filter(Boolean))]

const normalizeDate = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  if (/^\d{13}$/.test(normalized)) {
    const parsed = new Date(Number.parseInt(normalized, 10))
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10)
    }
  }

  const parsed = new Date(normalized)
  if (Number.isNaN(parsed.getTime())) return null

  return parsed.toISOString().slice(0, 10)
}

const buildFormData = (form) => {
  const formData = new FormData()
  Object.entries(form).forEach(([key, value]) => {
    formData.append(key, value)
  })
  return formData
}

const expectPublicResponse = (response, url) => {
  if (isHttpAccessChallenge(response) || !response.ok) throw buildHttpError(response, url)
  check(!response.url || response.url === url, 'public response redirected to a different URL')
}

const requestSignal = signal => signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000)

const defaultFetchText = async (url, { signal } = {}) => {
  const response = await fetch(url, {
    signal: requestSignal(signal),
    redirect: 'manual',
    credentials: 'omit',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/javascript,*/*;q=0.8',
    },
  })
  expectPublicResponse(response, url)
  return response.text()
}

const defaultFetchJson = async (url, options = {}) => {
  const headers = {
    'User-Agent': USER_AGENT,
    Accept: 'application/json,text/plain,*/*',
  }
  let body
  if (options.form) {
    body = buildFormData(options.form)
  } else if (options.json) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.json)
  }
  const response = await fetch(url, {
    method: options.method || 'GET',
    signal: requestSignal(options.signal),
    redirect: 'manual',
    credentials: 'omit',
    headers,
    body,
  })
  expectPublicResponse(response, url)
  return response.json()
}

const unwrapSearchRecord = (record = {}) => record?._source ?? record

const chooseDepartment = (...values) => {
  for (const value of values) {
    const normalized = normalizeWhitespace(value)
    if (!normalized || /^all departments$/i.test(normalized)) continue
    return normalized
  }
  return null
}

const buildExperienceRequired = (...records) => {
  for (const record of records) {
    const explicit = normalizeWhitespace(record?.experienceUIField || record?.yrsOfExperience)
    if (explicit) return explicit

    const min = Number.parseInt(
      String(record?.minYrsOfExperience ?? record?.minYearOfExperience ?? ''),
      10,
    )
    const max = Number.parseInt(
      String(record?.maxYrsOfExperience ?? record?.maxYearOfExperience ?? ''),
      10,
    )

    if (Number.isFinite(min) && Number.isFinite(max) && max > 0) {
      return `${min} - ${max} years`
    }

    if (Number.isFinite(min) && min > 0) {
      return `${min}+ years`
    }
  }

  return null
}

const normalizeEmploymentType = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null
  if (/^[A-Z]$/.test(normalized)) return null
  return normalized
}

const getFormattedLocation = (record = {}) => normalizeWhitespace(
  record?.jobLocationRecord?.[0]?.formattedLocation
    || record?.jobLocationRecord?.[0]?.location
    || record?.location
    || record?.locAgg,
)

const extractCity = (record = {}) => normalizeWhitespace(
  record?.jobLocationRecord?.[0]?.city
    || record?.city
    || getFormattedLocation(record)?.split(',')?.[0],
)

export const buildSearchPayload = ({ paginationStartNo = 0, keywords = '' } = {}) => ({
  filterCri: JSON.stringify({
    paginationStartNo: Math.max(0, Number(paginationStartNo) || 0),
    selectedCall: 'sort',
    sortCriteria: {
      name: 'modifiedDate',
      isAscending: false,
    },
    anyOfTheseWords: normalizeWhitespace(keywords) || '',
  }),
  domain: CAREERS_HOST,
  companyId: ZWAYAM_COMPANY_ID,
})

export const hasVerifiedCareersShellSignals = (html) => {
  const page = String(html ?? '')
  const hasVerifiedTitle = /<title>\s*Practo \| Careers\s*<\/title>/i.test(page)
  const hasVerifiedDescription = /<meta name="description" content="Practo Careers">/i.test(page)
  const hasVerifiedBaseHref = /<base href="\/practo\/">/i.test(page)
  const hasLegacyShell = /current_openings/i.test(page)
    && /Search Jobs/i.test(page)
  const hasCurrentShell = /<app-root>/i.test(page)
    && /current_openings/i.test(page)
    && /<script[^>]+src="runtime\.[^"]+\.js"[^>]*type="module"/i.test(page)
    && /<script[^>]+src="main\.[^"]+\.js"[^>]*type="module"/i.test(page)

  return hasVerifiedTitle
    && hasVerifiedDescription
    && hasVerifiedBaseHref
    && (hasLegacyShell || hasCurrentShell)
}

export const extractSearchRecords = (payload) =>
  Array.isArray(payload?.data?.data)
    ? payload.data.data.map((record) => unwrapSearchRecord(record)).filter(Boolean)
    : []

export const isSuppressedRecord = (record = {}) =>
  normalizeWhitespace(record.otherStatusOne) === 'Hidden'
  && normalizeWhitespace(record.otherStatusTwo) === 'Closed'
  && normalizeWhitespace(record.requisitionStatus) === 'A'
  && String(record.appliesNotBlocked ?? '') === '0'

export const allSearchRecordsAreSuppressed = (payload) => {
  const records = extractSearchRecords(payload)
  return records.length > 0 && records.every((record) => isSuppressedRecord(record))
}

export const extractPaginationSummary = (payload = {}) => ({
  hasNext: Boolean(payload?.data?.hasMoreData),
  pageSize: Number.parseInt(
    normalizeWhitespace(payload?.data?.facetedSearchConfig?.paginationHowMuch) || '',
    10,
  ) || DEFAULT_PAGE_SIZE,
  totalCount: Number(payload?.data?.totalCount) || 0,
})

export const buildJobDetailUrl = (jobUrl) => {
  const normalizedJobUrl = normalizeWhitespace(jobUrl)
  if (!normalizedJobUrl) return null
  return new URL(`jobview/${encodeURIComponent(normalizedJobUrl)}`, OFFICIAL_CAREERS_URL).toString()
}

export const buildDetailRequest = (record = {}) => ({
  jobUrl: normalizeWhitespace(record?.jobUrl || record?.sourceUrl)?.split('/').pop()?.split('?')[0] || null,
  externalSource: 'CareerSite',
  campusUrl: 'empty',
  companyId: ZWAYAM_DETAIL_COMPANY_ID,
})

const buildSearchJob = (record = {}) => ({
  title: normalizeWhitespace(record?.jobTitle),
  company: COMPANY,
  department: chooseDepartment(
    record?.DepartmentName,
    record?.departmentName,
    record?.text1,
    record?.text9,
  ),
  location: getFormattedLocation(record),
  city: extractCity(record),
  country: 'India',
  jobId: normalizeWhitespace(record?.jobCode || record?.newJobCode || record?.referenceNumber),
  requisitionId: normalizeWhitespace(record?.referenceNumber || record?.refNumber),
  sourceUrl: buildJobDetailUrl(record?.jobUrl),
  applyUrl: buildJobDetailUrl(record?.jobUrl),
  employmentType: normalizeEmploymentType(record?.text4 || record?.employmentType || record?.jobType),
  experienceRequired: buildExperienceRequired(record),
  minimumQualification: null,
  preferredQualification: null,
  requiredSkills: uniqueStrings([
    ...splitCsv(record?.skillSet),
    ...splitCsv(record?.desiredSkill),
    ...(Array.isArray(record?.desiredSkillList) ? record.desiredSkillList : []),
    ...(Array.isArray(record?.skillsToEvaluateList) ? record.skillsToEvaluateList : []),
  ]),
  postingDate: normalizeDate(record?.createDate || record?.createdDate),
  closingDate: normalizeDate(record?.endtDate || record?.endDate),
  jobDescription: stripTags(
    record?.shortDescriptionWithoutHtml
      || record?.mediumDescriptionWithoutHtml
      || record?.shortDescription,
  ),
  _listingRecord: record,
})

export const extractSearchResults = (payload = {}) => extractSearchRecords(payload)
  .map((record) => buildSearchJob(record))
  .filter(job => job.title && job.jobId && job.sourceUrl && getWorksites(job._listingRecord)?.some(site => site.country === 'India'))

export const extractJobDetail = (payload = {}, listing = {}) => {
  const detailRecord = payload ?? {}
  const listingRecord = listing._listingRecord || listing
  const detailDescription = [
    stripTags(detailRecord?.longDescription),
    stripTags(detailRecord?.role),
  ].filter(Boolean).join('\n')

  return {
    title: normalizeWhitespace(detailRecord?.jobTitle) || listing.title || null,
    company: COMPANY,
    department: chooseDepartment(
      detailRecord?.department?.departmentName,
      detailRecord?.departmentName,
      listing.department,
      listingRecord?.DepartmentName,
      listingRecord?.departmentName,
    ),
    location: getFormattedLocation(detailRecord) || listing.location || null,
    city: extractCity(detailRecord) || listing.city || extractCity(listingRecord),
    country: 'India',
    jobId: normalizeWhitespace(detailRecord?.jobCode || listing.jobId || listingRecord?.jobCode),
    requisitionId: normalizeWhitespace(
      detailRecord?.referenceNumber
        || detailRecord?.refNumber
        || listing.requisitionId
        || listingRecord?.referenceNumber,
    ),
    sourceUrl: buildJobDetailUrl(detailRecord?.jobUrl || listingRecord?.jobUrl) || listing.sourceUrl || null,
    applyUrl: buildJobDetailUrl(detailRecord?.jobUrl || listingRecord?.jobUrl) || listing.applyUrl || null,
    employmentType: normalizeEmploymentType(
      detailRecord?.jobConfigurationData?.['Employment Type']
        || detailRecord?.employmentType
        || listing.employmentType,
    ),
    experienceRequired: buildExperienceRequired(detailRecord, listingRecord, listing),
    minimumQualification: normalizeWhitespace(
      detailRecord?.jobConfigurationData?.['Education/Qualification']
        || detailRecord?.eduqualification,
    ),
    preferredQualification: null,
    requiredSkills: uniqueStrings([
      ...splitCsv(detailRecord?.jobConfigurationData?.['Skills Required']),
      ...splitCsv(detailRecord?.skillSet),
      ...splitCsv(detailRecord?.desiredSkill),
      ...(Array.isArray(detailRecord?.desiredSkillList) ? detailRecord.desiredSkillList : []),
      ...(Array.isArray(detailRecord?.skillsToEvaluateList) ? detailRecord.skillsToEvaluateList : []),
    ]),
    postingDate: normalizeDate(
      detailRecord?.createdDate
        || detailRecord?.createDate
        || listing.postingDate
        || listingRecord?.createDate,
    ),
    closingDate: normalizeDate(detailRecord?.endtDate || detailRecord?.endDate || listing.closingDate),
    jobDescription: detailDescription || listing.jobDescription || null,
  }
}

function nativeClientUrl(html) {
  const doc = readNativeDocument(html)
  const scripts = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'module'
    && !Object.hasOwn(node.attrs, 'nomodule') && /^main\.[a-f0-9]+\.js$/i.test(node.attrs.src || ''))
  check(scripts.length === 1, 'current careers shell does not declare one public search client')
  return new URL(scripts[0].attrs.src, OFFICIAL_CAREERS_URL).href
}

const clientDeclaresPublicApi = program => typeof program === 'string'
  && /\bDOMAIN\s*:\s*["']careers\.practo\.com["']/.test(program)
  && /\bAPIENDPOINTNEW\s*:\s*["']https:\/\/public\.zwayam\.com\/["']/.test(program)
  && /\bv1\s*:\s*["']jobs\/search["']/.test(program)
  && /\bgetJobData\s*:\s*["']jobs-service\/v1\/jobs\/careersite["']/.test(program)
  && /\bpath\s*:\s*["']jobview\/:jobUrl["']/.test(program)

function getWorksites(record) {
  const value = normalizeWhitespace(record.locationSeparatedbySlash) || getFormattedLocation(record)
  if (!value) return null
  const sites = value.split(/\s*\/\s*/).map(location => ({
    location: normalizeWhitespace(location),
    country: nativeLocationCountryName(normalizeWhitespace(location)),
  }))
  return sites.every(site => site.location && site.country) ? sites : null
}

function readRosterPage(payload, start) {
  const records = extractSearchRecords(payload)
  const summary = extractPaginationSummary(payload)
  const { totalCount, pageSize, hasNext } = summary
  const nativeTotal = payload?.data?.totalCount
  check(payload?.code === 200 && Array.isArray(payload.data?.data)
    && typeof payload.data.hasMoreData === 'boolean' && /^(?:0|[1-9]\d*)$/.test(String(nativeTotal))
    && Number.isSafeInteger(totalCount) && Number.isSafeInteger(pageSize) && pageSize > 0,
  'public search did not return a successful bounded roster page')
  check(records.length === payload.data.data.length
    && records.length === Math.min(pageSize, Math.max(0, totalCount - start))
    && hasNext === (start + records.length < totalCount), 'public search pagination does not reconcile')
  for (const record of records) {
    check(String(record.companyId) === ZWAYAM_DETAIL_COMPANY_ID && /^[1-9]\d*$/.test(String(record.id))
      && typeof record.jobUrl === 'string' && /^[\w-]+$/.test(record.jobUrl) && normalizeWhitespace(record.jobTitle)
      && normalizeWhitespace(record.jobCode || record.referenceNumber),
    'public roster contains a foreign or incomplete role identity')
  }
  return { records, ...summary }
}

// The portal lists jobs by native numeric status and career-site identity.
// Its auxiliary Hidden/Closed flags also appear on active public postings.
function qualifyDetail(record, detail, scrapedAt) {
  if (String(detail?.companyId) !== ZWAYAM_DETAIL_COMPANY_ID || String(detail.id) !== String(record.id)
    || String(detail.jobCode) !== String(record.jobCode || record.referenceNumber)
    || detail.jobUrl !== record.jobUrl || normalizeWhitespace(detail.jobTitle) !== normalizeWhitespace(record.jobTitle)
    || ![1, '1'].includes(record.status) || ![1, '1'].includes(detail.status)
    || [true, 1, 'true', '1'].includes(detail.privateJobShare)) return null

  const listingSites = getWorksites(record)
  const detailSites = getWorksites(detail)
  if (!listingSites || !detailSites || JSON.stringify(listingSites) !== JSON.stringify(detailSites)) return null
  const india = detailSites.filter(site => site.country === 'India')
  if (!india.length) return { job: null }

  const rawDeadline = detail.endtDate || detail.endDate || record.endtDate || record.endDate
  const closingDate = normalizeDate(rawDeadline)
  if (rawDeadline && !closingDate) return null
  if (closingDate && Date.parse(closingDate) + 86_400_000 <= Date.parse(scrapedAt)) return { job: null }

  const jobDescription = [stripTags(detail.longDescription), stripTags(detail.role)].filter(Boolean).join('\n')
  if (!jobDescription) return null
  const job = extractJobDetail(detail, buildSearchJob(record))
  return { job: {
    ...job,
    location: india.map(site => site.location).join(' / '),
    city: india[0].location.split(',')[0].trim(),
    jobDescription,
    source: SOURCE,
    link: job.applyUrl || job.sourceUrl,
    scrapedAt,
    sourceScopeComplete: false,
    lifecycleCleanupAllowed: false,
  } }
}

const rosterSignature = rows => JSON.stringify(rows.map(row => [
  String(row.id), row.jobCode, row.jobUrl, row.jobTitle, row.status, row.companyId,
  row.createdDate, row.modifiedDate, row.location, row.locAgg, row.locationSeparatedbySlash,
  row.jobLocationRecord, row.endtDate, row.endDate,
]).sort((left, right) => left[0].localeCompare(right[0])))

export const createPractoScraper = ({
  maxPages = DEFAULT_MAX_PAGES,
  maxJobs = DEFAULT_MAX_JOBS,
  sourceTimeoutMs = 90000,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({ fetchText = defaultFetchText, fetchJson = defaultFetchJson, signal } = {}) {
    check(Number.isSafeInteger(maxPages) && maxPages > 0 && maxPages <= 30
      && Number.isSafeInteger(maxJobs) && maxJobs > 0 && maxJobs <= 300
      && Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000,
    'invalid source bounds')
    const deadline = AbortSignal.timeout(sourceTimeoutMs)
    const active = signal ? AbortSignal.any([signal, deadline]) : deadline
    let pagesFetched = 0
    const load = async (fetcher, url, options = {}) => {
      active.throwIfAborted()
      const answer = await fetcher(url, { ...options, signal: active })
      active.throwIfAborted()
      pagesFetched++
      return answer
    }

    const careersHtml = await load(fetchText, OFFICIAL_CAREERS_URL)
    check(hasVerifiedCareersShellSignals(careersHtml), 'verified careers shell changed')
    const client = await load(fetchText, nativeClientUrl(careersHtml))
    check(clientDeclaresPublicApi(client), 'careers client no longer declares the registered public search and detail API')

    const readRoster = async () => {
      const records = []
      const ids = new Set()
      const slugs = new Set()
      let total, pageSize, start = 0
      for (let page = 0; page < maxPages; page++) {
        const form = buildSearchPayload({ paginationStartNo: start })
        const result = readRosterPage(await load(fetchJson, SEARCH_API_URL, { method: 'POST', form }), start)
        total ??= result.totalCount
        pageSize ??= result.pageSize
        check(total === result.totalCount && pageSize === result.pageSize, 'public search pagination changed')
        for (const row of result.records) {
          check(!ids.has(String(row.id)) && !slugs.has(row.jobUrl), 'public search repeated a native role identity')
          ids.add(String(row.id))
          slugs.add(row.jobUrl)
          records.push(row)
        }
        if (!result.hasNext) break
        start += pageSize
      }
      return { records, total }
    }

    const opening = await readRoster()
    const scrapedAt = new Date(now()).toISOString()
    const jobs = []
    let unresolved = 0
    for (const row of opening.records) {
      if (jobs.length >= maxJobs) {
        unresolved++
        continue
      }
      let detail
      try {
        detail = await load(fetchJson, DETAIL_API_URL, { method: 'POST', json: buildDetailRequest(row) })
      } catch (error) {
        active.throwIfAborted()
        if (error.abortRetries || [401, 403, 429].includes(error.httpStatus ?? error.status)) throw error
        unresolved++
        continue
      }
      const result = qualifyDetail(row, detail, scrapedAt)
      if (!result) unresolved++
      else if (result.job) jobs.push(result.job)
    }

    const closing = await readRoster()
    check(opening.total === closing.total && rosterSignature(opening.records) === rosterSignature(closing.records),
      'closing public roster changed during extraction')

    const listingComplete = opening.records.length === opening.total && unresolved === 0
    if (!listingComplete) for (const job of jobs) job.sourceListingComplete = false
    attachSourceObservationEvidence(jobs, {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: opening.records.length,
      observedVacancyCount: opening.records.length, sourceScopeComplete: false,
    })
    return attachInventoryEvidence(jobs, {
      status: listingComplete ? opening.total === 0 ? 'verified-empty' : 'complete-inventory' : 'discovery-only',
      surface: OFFICIAL_CAREERS_URL, firstParty: true, listingComplete, lifecycleCleanupAllowed: false,
      pagesFetched, reportedTotal: opening.total, indiaFacetCount: listingComplete ? jobs.length : null, verifiedAt: scrapedAt,
      reason: listingComplete ? 'practo-reconciled-public-zwayam-roster' : 'practo-public-zwayam-has-unresolved-records',
    })
  },
})

export const run = async (options = {}) => createPractoScraper(options).run(options)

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
