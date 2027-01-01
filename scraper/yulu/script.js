import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { fetchJsonWithRetry, fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'
import { getValidIndiaCityForJob } from '../../src/utils/publicJobLocationScope.js'
import { PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'yulu'
export const COMPANY = 'Yulu'
export const OFFICIAL_BRAND = 'Yulu'
export const CAREERS_URL = 'https://careers.yulu.bike/'
export const JOBS_BOARD_URL = 'https://yulu.mynexthire.com/employer/jobs/careers'
export const REQUISITION_LIST_URL =
  'https://yulu.mynexthire.com/employer/careers/reqlist/get'
export const CLIENT_DETAILS_URL =
  'https://yulu.mynexthire.com/employer/jobboard/details_by_shortname/get/yulu/'
export const DISPOSITION =
  'verified-first-party-careers-shell-with-mynexthire-public-openings'
export const EXPECTED_LISTINGS_ERROR_MESSAGE =
  'Unable to process your request at this time; please try a little later or contact your administrator!'
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
const CANDIDATE_PAGE_URL = 'https://yulu.careers.mynexthire.io/jd'
const INTEGRATION_URL = 'https://yulu.mynexthire.com/employer/ui/js/jobboard/careers-integration.js'
const ACTIVE_REQUISITION_STATUS = 3
const ROLE_ID = /^[1-9]\d*$/

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeText = (value = '') =>
  String(value ?? '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim()

export const buildListingsRequestBody = () => ({
  source: 'careers',
  code: '',
  filterByBuId: -1,
})

export const hasVerifiedCareersSurface = (html = '') => {
  const document = readNativeDocument(html)
  const scripts = document.nodes(node => node.tag === 'script')
  const brand = document.nodes(node => ['h1', 'h2', 'h3'].includes(node.tag))
    .some(node => /\blife at yulu\b/i.test(document.text(node)))
  return brand && scripts.filter(node => node.attrs.src === INTEGRATION_URL).length === 1
    && scripts.some(node => !node.attrs.src && /mnh_ci_onreadystatechange\(\s*["']careers["'],\s*["']yulu["']\s*,/i.test(node.raw ?? ''))
}

export const hasExpectedListingsError = (payload = {}) =>
  normalizeText(payload?.errorMessage) === EXPECTED_LISTINGS_ERROR_MESSAGE

const hasEnumerableListingsPayload = (payload = {}) =>
  !normalizeText(payload?.errorMessage) && Array.isArray(payload?.reqDetailsBOList)

const check = (condition, message) => nativeContract(condition, 'Yulu ' + message)

const assertVerifiedCareersSurface = (html = '') => {
  check(hasVerifiedCareersSurface(html),
    'verified careers shell no longer matches the first-party MyNextHire handoff contract.',
  )
}

const readRequisitionRoster = (payload = {}) => {
  check(hasEnumerableListingsPayload(payload), 'public MyNextHire requisition contract changed materially')
  const requisitions = payload.reqDetailsBOList
  const ids = requisitions.map(record => normalizeText(record?.reqId))
  check(ids.every(id => ROLE_ID.test(id) && Number.isSafeInteger(Number(id))) && new Set(ids).size === ids.length,
    'public MyNextHire roster contains a duplicate or invalid requisition identity')
  return requisitions
}

const defaultFetchHtml = (url, { signal } = {}) => fetchTextWithRetry(url, {
  headers: {
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'User-Agent': USER_AGENT,
  },
  label: SOURCE,
  redirect: 'error',
  credentials: 'omit',
  signal,
  timeoutMs: 15000,
})

const defaultFetchJson = (url, options = {}) => fetchJsonWithRetry(url, {
  method: options.method || 'GET',
  headers: {
    Accept: 'application/json,text/plain,*/*',
    'User-Agent': USER_AGENT,
    ...(options.headers || {}),
  },
  body: options.body,
  label: SOURCE,
  redirect: 'error',
  credentials: 'omit',
  signal: options.signal,
  timeoutMs: 15000,
})

const verifyClient = client => {
  const sites = client?.tenantPreferencesMap?.career_page_url?.url
  check(client?.clientName === COMPANY && client.companyWebsite === 'https://www.yulu.bike/' && Array.isArray(sites),
    'public MyNextHire client no longer identifies the Yulu careers tenant')
  for (const [pageType, url] of [['list', CAREERS_URL], ['jd', CANDIDATE_PAGE_URL], ['application', CANDIDATE_PAGE_URL]]) {
    const routes = sites.filter(site => site?.pageType === pageType)
    check(routes.length === 1 && routes[0].url === url, 'public MyNextHire client changed its ' + pageType + ' route')
  }
}

const formatEmploymentType = (value) => {
  const normalized = normalizeText(value)?.toLowerCase()
  if (!normalized) return null

  const mapped = {
    'full-time': 'Full-time',
    fulltime: 'Full-time',
    contract: 'Contract',
    intern: 'Internship',
  }

  return mapped[normalized] || normalized[0].toUpperCase() + normalized.slice(1)
}

const formatExperienceRange = (minYears, maxYears) => {
  const min = Number(minYears)
  const max = Number(maxYears)
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null
  if (min <= 0 && max <= 0) return null
  return `${min}-${max} years`
}

const normalizePostingDate = (value) => {
  const normalized = normalizeText(value)
  if (!normalized) return null

  const parsed = Date.parse(normalized)
  if (!Number.isFinite(parsed)) return null

  return new Date(parsed).toISOString()
}

const buildMynextHireLink = (baseUrl, reqId, pageType) => {
  const encodedContext = Buffer
    .from(JSON.stringify({
      pageType,
      cvSource: 'careers',
      reqId: Number.parseInt(String(reqId), 10),
      requester: {
        id: '',
        code: '',
        name: '',
      },
      page: 'careers',
      bufilter: -1,
      customFields: {},
    }), 'utf8')
    .toString('base64')

  return `${baseUrl}?src${encodeURIComponent('=')}careers${encodeURIComponent('&')}p${encodeURIComponent('=')}${encodedContext}`
}

const qualifyOffice = (office, requisitionCountry) => {
  const label = normalizeText(office?.office)
  const address = normalizeText(office?.address)
  const locationCountry = nativeLocationCountryName(label)
  const addressCountry = nativeLocationCountryName(address)
  const countries = new Set([requisitionCountry, locationCountry, addressCountry].filter(Boolean))
  if (countries.size > 1) return null
  const [country] = countries
  if (country && country !== 'India') return { country }

  const city = getValidIndiaCityForJob({ city: label, country })
  if (!city) return null
  if (country === 'India') return { country, city }

  // MyNextHire currently leaves countryCode null. Its typed office address
  // corroborates the city with a matching locality and an Indian PIN.
  const hasIndianPostalAddress = city !== 'Remote' && /,\s*[^,]+\s+[1-9]\d{5}$/.test(address)
    && address.split(',').some(part => normalizeCity(part.trim()) === city)
  return hasIndianPostalAddress ? { country: 'India', city } : null
}

export const buildJobUrl = (reqId) => buildMynextHireLink(CANDIDATE_PAGE_URL, reqId, 'jd')
export const buildApplyUrl = (reqId) => buildMynextHireLink(CANDIDATE_PAGE_URL, reqId, 'application')

const qualifyRequisition = (record) => {
  const reqId = normalizeText(record?.reqId)
  const title = normalizeText(record?.reqTitle)
  const jobDescription = normalizeText(record?.jdDisplay)
  if (!ROLE_ID.test(reqId) || !Number.isSafeInteger(Number(reqId)) || !title
    || record.statusId !== ACTIVE_REQUISITION_STATUS || !hasSourceDescription({ jobDescription })
    || !/\b(?:about|at|join)\s+yulu\b/i.test(jobDescription)) return null

  const requisitionCountry = nativeCountryName(record.countryCode)
  if (record.countryCode && !requisitionCountry) return null
  if (record.locationList != null && !Array.isArray(record.locationList)) return null
  const nativeOffices = record.locationList?.length
    ? record.locationList
    : [{ office: record.location, address: record.locationAddress }]
  const offices = nativeOffices.map(office => qualifyOffice(office, requisitionCountry))
  if (offices.some(office => !office)) return null
  const cities = [...new Set(offices.filter(office => office.country === 'India').map(office => office.city))]
  if (!cities.length) return { job: null }

  return { job: {
    title,
    company: COMPANY,
    department: normalizeText(record.buName) || normalizeText(record.careerStream),
    location: cities.map(city => city + ', India').join(' | '),
    city: cities[0],
    country: 'India',
    jobId: reqId,
    requisitionId: reqId,
    sourceUrl: buildJobUrl(reqId),
    applyUrl: buildApplyUrl(reqId),
    employmentType: formatEmploymentType(record.employmentType),
    experienceRequired: formatExperienceRange(record.expMin, record.expMax),
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: normalizePostingDate(record.approvedOn),
    closingDate: null,
    jobDescription,
    remoteStatus: cities.includes('Remote') ? 'Remote' : null,
  } }
}

export const extractJobs = (payload = {}) => hasEnumerableListingsPayload(payload)
  ? readRequisitionRoster(payload).map(record => qualifyRequisition(record)?.job).filter(Boolean)
  : []

const rosterSignature = records => JSON.stringify(records.map(record => [
  normalizeText(record.reqId), record.statusId, normalizeText(record.reqTitle), normalizeText(record.buName),
  normalizeText(record.jdDisplay), record.countryCode, record.approvedOn, record.employmentType,
  record.expMin, record.expMax, record.careerStream, record.location, record.locationAddress,
  Array.isArray(record.locationList) ? record.locationList.map(office => [office?.office, office?.address]) : record.locationList,
]).sort((a, b) => a[0].localeCompare(b[0])))

export const createYuluScraper = ({
  careersUrl = CAREERS_URL,
  requisitionListUrl = REQUISITION_LIST_URL,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({ fetchHtml = defaultFetchHtml, fetchJson = defaultFetchJson, signal } = {}) {
    const budget = AbortSignal.any([AbortSignal.timeout(75000), ...(signal ? [signal] : [])])
    budget.throwIfAborted()
    const careersHtml = await fetchHtml(careersUrl, { signal: budget })
    assertVerifiedCareersSurface(careersHtml)

    budget.throwIfAborted()
    verifyClient(await fetchJson(CLIENT_DETAILS_URL, { signal: budget }))
    const requestListings = () => fetchJson(requisitionListUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(buildListingsRequestBody()),
      signal: budget,
    })

    budget.throwIfAborted()
    const opening = await requestListings()
    const scrapedAt = now()
    const evidence = { surface: careersUrl, firstParty: true, lifecycleCleanupAllowed: false, verifiedAt: scrapedAt }
    if (hasExpectedListingsError(opening)) {
      return attachInventoryEvidence([], {
        ...evidence, status: 'coverage-gap', listingComplete: false, pagesFetched: 3,
        reason: 'yulu-mynexthire-public-list-temporarily-unavailable',
      })
    }

    const records = readRequisitionRoster(opening)
    const results = records.map(qualifyRequisition)
    budget.throwIfAborted()
    const closing = readRequisitionRoster(await requestListings())
    check(rosterSignature(records) === rosterSignature(closing), 'closing MyNextHire roster changed during extraction')

    const listingComplete = results.every(Boolean)
    const jobs = results.filter(result => result?.job).map(({ job }) => ({
      ...job, source: SOURCE, link: job.applyUrl, scrapedAt,
    }))
    attachSourceObservationEvidence(jobs, {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: records.length,
      observedVacancyCount: records.length, sourceScopeComplete: false,
    })
    return attachInventoryEvidence(jobs, {
      ...evidence, status: listingComplete ? jobs.length ? 'complete-inventory' : 'verified-empty' : 'coverage-gap',
      listingComplete, pagesFetched: 4, reportedTotal: listingComplete && !jobs.length ? 0 : records.length,
      indiaFacetCount: listingComplete ? jobs.length : null,
      reason: listingComplete ? 'yulu-reconciled-mynexthire-roster' : 'yulu-mynexthire-requisition-verification-incomplete',
    })
  },
})

export const run = async (options = {}) => createYuluScraper().run(options)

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
