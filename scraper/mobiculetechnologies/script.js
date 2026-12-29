import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const SOURCE = 'mobiculetechnologies'
export const COMPANY = 'Mobicule Technologies'
export const HOMEPAGE_URL = 'https://mobicule.com/'
export const CAREERS_URL = 'https://mobicule.com/careers/'
export const CAREERS_PORTAL_URL = 'https://mobiculetechnologies.greythr.com/hire/jobs/'
export const CAREERS_API_URL = 'https://mobiculetechnologies.greythr.com/hire/api/career/published_jobs/'
export const COMPANY_API_URL = 'https://mobiculetechnologies.greythr.com/hire/api/career/get_company_details/'
export const FILTERS_API_URL = 'https://mobiculetechnologies.greythr.com/hire/api/sourcing/filters/'
export const DETAIL_API_ROOT = 'https://mobiculetechnologies.greythr.com/hire/api/career/get_job/'
const LEGACY_PORTAL_URL = 'https://mobicule.zohorecruit.com/jobs/Careers'
const LEGACY_API_URL = 'https://mobicule.zohorecruit.com/recruit/v2/public/Job_Openings?pagename=Careers&source=CareerSite'

export const PROVIDER_METADATA = {
  source: SOURCE,
  companyName: COMPANY,
  officialBrandName: 'Mobicule',
  adapter: 'script',
  modulePath: '../../scraper/mobiculetechnologies/script.js',
  homepageUrl: HOMEPAGE_URL,
  companyCareerPage: CAREERS_URL,
  careersPortalUrl: CAREERS_PORTAL_URL,
  careersApiUrl: CAREERS_API_URL,
  atsPlatform: 'greythr',
  countryFilter: 'India',
  paginationStrategy: 'first-party-greythr-handoff-plus-published-jobs-feed',
  extractionStrategy: 'verified-first-party-handoff+greythr-company-identity+published-feed+filters+job-details',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'mobicule.com',
  verifiedOn: '2026-10-03',
  verifiedSurfaceSummary:
    'Verified on October 3, 2026 that https://mobicule.com/careers/ now hands applicants to https://mobiculetechnologies.greythr.com/hire/jobs/. The branded greytHR company endpoint and published jobs feed listed three roles, with location IDs mapped to Mumbai and Pune by the same public portal filters. All three job detail endpoints were published and matched the feed.',
  dryRunFile: 'mobiculetechnologies/jobs.json',
}

const normalizeWhitespace = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

const normalizeEmploymentType = (value) => {
  const normalized = normalizeWhitespace(value).toLowerCase()
  if (!normalized) return null
  if (/intern/.test(normalized)) return 'Internship'
  if (/part.?time/.test(normalized)) return 'Part-time'
  if (/contract|consult/.test(normalized)) return 'Contract'
  if (/full.?time/.test(normalized)) return 'Full-time'
  return normalizeWhitespace(value)
}

export const hasOfficialCareersSignal = (html = '') => {
  const page = String(html ?? '')
  return /<title>\s*Join Us \| Careers At Mobicule Technologies\s*<\/title>/i.test(page)
    && /Where Innovation Meets/i.test(page)
    && /Explore opportunities/i.test(page)
    && page.includes(LEGACY_PORTAL_URL)
}

export const hasCurrentCareersSignal = (html = '') => {
  const page = String(html ?? '')
  if (!/<title>\s*Join Us \| Careers At Mobicule Technologies\s*<\/title>/i.test(page)
    || !/Where Innovation Meets/i.test(page) || !/Explore opportunities/i.test(page)) return false
  try {
    const document = readNativeDocument(page)
    return document.nodes(node => node.tag === 'a' && node.attrs.href === CAREERS_PORTAL_URL && !node.attrs.onclick).length > 0
  } catch {
    return false
  }
}

const cleanDescription = (html) => String(html ?? '')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, ' ').trim()

// Match whole native filter labels, never a city substring in a mixed scope.
const VERIFIED_INDIA_CITIES = new Set(['Mumbai', 'Pune', 'Nipani', 'Chennai', 'Bangalore'])
const NATIVE_ID_PATTERN = /^[0-9a-f-]{36}$/i

const resolvesToDifferentOnHoldJob = (row, id, detail, sourceUrl) => {
  const job = detail?.job
  const listedRequisition = normalizeWhitespace(row.req_id), detailRequisition = normalizeWhitespace(job?.req_id)
  return detail?.job_status === 'on_hold' && job?.published_on_career_page === null
    && typeof job.id === 'string' && NATIVE_ID_PATTERN.test(job.id) && job.id !== id
    && listedRequisition && detailRequisition && detailRequisition !== listedRequisition
    && job.title === row.title && job.slug === row.slug && job.apply_url === sourceUrl
}

const runCurrentPortal = async ({ fetchText, fetchJson, now }) => {
  const shell = await fetchText(CAREERS_PORTAL_URL)
  if (!/<title>Jobs at MOBICULE TECHNOLOGIES PRIVATE LIMITED<\/title>/i.test(shell)) {
    throw new Error('Mobicule greytHR portal identity changed')
  }
  const company = await fetchJson(COMPANY_API_URL)
  if (company?.company_name !== 'MOBICULE TECHNOLOGIES PRIVATE LIMITED') {
    throw new Error('Mobicule greytHR company identity changed')
  }
  const filters = await fetchJson(FILTERS_API_URL)
  const inventory = await fetchJson(CAREERS_API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  const locations = filters?.category?.find(item => item?.name === 'Location')?.values
  if (!Array.isArray(locations) || !Array.isArray(inventory?.data)) {
    throw new Error('Mobicule greytHR inventory contract changed')
  }
  const cityById = new Map()
  for (const item of locations) {
    const id = String(item?.id ?? '')
    if (!/^\d+$/.test(id) || typeof item?.name !== 'string' || !item.name.trim() || cityById.has(id)) {
      throw new Error('Mobicule greytHR location filter changed')
    }
    cityById.set(id, item.name)
  }
  const ids = new Set(), slugs = new Set()
  const jobs = [], nativeDetails = [], heldNativeRecords = []
  for (const row of inventory.data) {
    const id = String(row?.id ?? ''), slug = String(row?.slug ?? '')
    if (!NATIVE_ID_PATTERN.test(id) || !/^[a-z0-9-]+$/.test(slug)
      || !normalizeWhitespace(row?.title) || !Array.isArray(row?.locations)
      || !row.locations.length || ids.has(id) || slugs.has(slug)) {
      throw new Error('Mobicule greytHR inventory contains an invalid or duplicate job')
    }
    ids.add(id); slugs.add(slug)
    const cities = [...new Set(row.locations.map(locationId => cityById.get(String(locationId))))]
    if (cities.some(city => !VERIFIED_INDIA_CITIES.has(city))) {
      throw new Error('Mobicule greytHR job geography is unverified')
    }
    const sourceUrl = `${CAREERS_PORTAL_URL}${slug}`
    const detail = await fetchJson(`${DETAIL_API_ROOT}${slug}/`)
    nativeDetails.push({ sourceUrl, detail })
    if (resolvesToDifferentOnHoldJob(row, id, detail, sourceUrl)) {
      // A reused slug can still resolve to an older, unpublished requisition.
      heldNativeRecords.push({ slug, listedJobId: id, detailJobId: detail.job.id,
        reason: 'native-slug-resolves-to-different-on-hold-requisition' })
      continue
    }
    if (detail?.job_status !== 'published' || detail?.job?.id !== id
      || detail.job.title !== row.title || detail.job.slug !== slug
      || detail.job.apply_url !== sourceUrl
      || !cleanDescription(detail.job.description)
      || JSON.stringify(detail.job.locations) !== JSON.stringify(row.locations)) {
      throw new Error(`Mobicule greytHR detail changed: ${slug}`)
    }
    const published = new Date(detail.job.published_on_career_page)
    if (!Number.isFinite(published.getTime())) throw new Error('Mobicule greytHR posting date is invalid')
    jobs.push({
      title: row.title, company: COMPANY, location: [...cities, 'India'].join(', '),
      city: cities[0], country: 'India', jobId: id, requisitionId: normalizeWhitespace(row.req_id) || id,
      sourceUrl, applyUrl: sourceUrl, employmentType: normalizeEmploymentType(row.job_type),
      experienceRequired: null, jobDescription: cleanDescription(detail.job.description),
      postingDate: published.toISOString().slice(0, 10),
      link: sourceUrl, source: SOURCE, atsPlatform: PROVIDER_METADATA.atsPlatform, scrapedAt: now(),
      sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false,
    })
  }
  attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows',
    observedRecordCount: inventory.data.length, observedVacancyCount: inventory.data.length,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: SOURCE, nativePortalHTML: shell, nativeCompany: company, nativeFilters: filters,
    nativeInventory: inventory, nativeDetails, heldNativeRecords, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, { status: 'discovery-only', surface: CAREERS_API_URL,
    firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
    pagesFetched: 5 + nativeDetails.length, reportedTotal: inventory.data.length, indiaFacetCount: null,
    verifiedAt: now(), reason: heldNativeRecords.length
      ? 'matched-native-details-and-on-hold-slug-conflicts-retained;closing-and-company-wide-coverage-unverified'
      : 'current-published-native-roles-and-matched-full-details-retained;closing-and-company-wide-coverage-unverified' })
}

export const extractIndiaJobs = (payload) => (Array.isArray(payload?.data) ? payload.data : [])
  .filter((record) => /india/i.test(normalizeWhitespace(record.Country)))
  .map((record) => {
    const title = normalizeWhitespace(record.Posting_Title || record.Job_Opening_Name)
    const location = normalizeWhitespace(
      [record.City, record.State, record.Country].filter(Boolean).join(', '),
    )
    const sourceUrl = normalizeWhitespace(record.$url)
    const jobId = normalizeWhitespace(record.id)

    if (!title || !location || !sourceUrl || !jobId) return null

    return {
      title,
      company: COMPANY,
      location,
      city: normalizeWhitespace(record.City) || null,
      state: normalizeWhitespace(record.State) || null,
      country: normalizeWhitespace(record.Country),
      jobId,
      requisitionId: jobId,
      sourceUrl,
      applyUrl: sourceUrl,
      employmentType: normalizeEmploymentType(record.Job_Type),
      experienceRequired: normalizeWhitespace(record.Work_Experience) || null,
      description: normalizeWhitespace(record.Job_Description) || null,
    }
  })
  .filter(Boolean)

export const run = async ({
  fetchText = async (url) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
    return response.text()
  },
  fetchJson = async (url, options) => {
    const response = await fetch(url, options)
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
    return response.json()
  },
  now = () => new Date().toISOString(),
} = {}) => {
  const careersHtml = await fetchText(CAREERS_URL)
  if (hasCurrentCareersSignal(careersHtml)) return runCurrentPortal({ fetchText, fetchJson, now })
  if (!hasOfficialCareersSignal(careersHtml)) {
    throw new Error('Mobicule Technologies verified first-party careers page changed materially')
  }

  const payload = await fetchJson(LEGACY_API_URL)
  if (payload?.code !== 'success' || !Array.isArray(payload?.data)) {
    throw new Error('Mobicule Technologies public Zoho Recruit payload changed materially')
  }

  const jobs = extractIndiaJobs(payload)
  if (!jobs.length) {
    throw new Error('Mobicule Technologies public Zoho Recruit payload no longer exposes India jobs')
  }

  return jobs.map((job) => ({
    ...job,
    link: job.applyUrl || job.sourceUrl,
    source: SOURCE,
    scrapedAt: now(),
  }))
}
