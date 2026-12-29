import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { nativeCountryName, nativeDate } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const SOURCE = 'neptuneretailsolutions'
export const COMPANY = 'Neptune Retail Solutions'
export const ABOUT_URL = 'https://neptuneretailsolutions.com/about-us/'
export const FIELD_JOBS_HANDOFF_URL = 'https://neptuneretailsolutions.pinpointhq.com/'
export const CORPORATE_JOBS_URL = 'https://neptuneretailsolutions.bamboohr.com/careers'
const FIELD_LIST_URL = new URL('/postings.json', FIELD_JOBS_HANDOFF_URL).href
const CORPORATE_LIST_URL = CORPORATE_JOBS_URL + '/list'

const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const id = value => /^[1-9]\d{0,14}$/.test(String(value ?? '')) ? String(value) : null
const requireEvidence = (condition, message) => {
  if (!condition) throw firstPartyFailure(SOURCE, message, { sourceScopeComplete: false, lifecycleCleanupAllowed: false })
}

function publishedUrl(value, base) {
  try { return new URL(value, base).href } catch { return null }
}

function currentHandoffs(html) {
  const page = readNativeDocument(html)
  requireEvidence(activeHead(html).titles.some(title => title.includes(COMPANY)), 'Missing Neptune publisher identity')
  for (const [label, url] of [['Browse Field Positions', FIELD_JOBS_HANDOFF_URL], ['Browse Corporate Positions', CORPORATE_JOBS_URL]]) {
    const declarations = page.nodes(node => node.tag === 'a' && text(page.text(node)) === label)
    requireEvidence(declarations.length > 0 && declarations.every(node => publishedUrl(node.attrs.href, ABOUT_URL) === url),
      'Neptune careers handoff changed')
  }
}

function jsonPayload(body, label) {
  try { return JSON.parse(body) } catch { throw firstPartyFailure(SOURCE, 'Invalid native ' + label + ' JSON') }
}

function readFieldDirectory(html) {
  const page = readNativeDocument(html)
  requireEvidence(activeHead(html).titles.includes('Jobs at Neptune Retail Solutions | Neptune Retail Solutions Careers'), 'Missing Pinpoint employer identity')
  const component = name => {
    const nodes = page.nodes(node => node.tag === 'script' && node.attrs.type === 'application/json' && node.attrs['data-component-name'] === name)
    requireEvidence(nodes.length === 1, 'Missing native Pinpoint ' + name + ' declaration')
    return jsonPayload(nodes[0].raw, 'Pinpoint publisher')
  }
  const jobs = component('External::Jobs')
  const filters = component('External::Filters')
  requireEvidence(jobs?.url === '/postings.json' && jobs.showPagination === false
    && text(jobs.target) && jobs.target === filters?.target
    && Array.isArray(jobs.excludeFilters) && jobs.excludeFilters.every(filter => Array.isArray(filter?.values) && !filter.values.length),
  'Pinpoint no longer declares an unfiltered native vacancy list')
  const locations = Array.isArray(filters.filters) ? filters.filters.filter(filter => filter?.attribute === 'location_id') : []
  requireEvidence(locations.length === 1 && Array.isArray(locations[0].items), 'Missing Pinpoint location directory')
  const directory = new Map()
  for (const row of locations[0].items) {
    const key = id(row?.value)
    const label = text(row?.label)
    const country = nativeCountryName(row?.country)
    requireEvidence(key && label && country && !directory.has(key), 'Unusable or duplicate Pinpoint location directory row')
    directory.set(key, { label, country })
  }
  return directory
}

function readFieldRoster(body, directory) {
  const payload = jsonPayload(body, 'Pinpoint vacancies')
  requireEvidence(Array.isArray(payload?.data) && Object.keys(payload).length === 1, 'Pinpoint returned a different or incomplete list envelope')
  const ids = new Set()
  const urls = new Set()
  return payload.data.map(row => {
    const nativeId = id(row?.id)
    const roleUrl = publishedUrl(row?.path, FIELD_JOBS_HANDOFF_URL)
    const slug = typeof row?.path === 'string' ? /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?postings\/([a-z0-9-]+)$/i.exec(row.path)?.[1] : null
    const title = text(row?.title)
    requireEvidence(nativeId && slug && title && row.url === roleUrl && !ids.has(nativeId) && !urls.has(roleUrl),
      'Invalid or duplicate public Pinpoint vacancy identity')
    ids.add(nativeId)
    urls.add(roleUrl)
    const location = directory.get(id(row.location?.id))
    const country = location && text(row.location?.name) === location.label && row.workplace_type === 'onsite'
      ? location.country : null
    const description = [row.description, row.key_responsibilities, row.skills_knowledge_expertise]
      .map(extractActiveDescription).filter(Boolean).join('\n\n') || null
    return { jobId: slug, requisitionId: slug, nativePostingId: nativeId, title, department: text(row.job?.department?.name) || null,
      country, location: country ? location.label : null, city: country ? text(row.location?.city) || null : null,
      nativeLocationLabel: text(row.location?.name) || null, nativeWorkplaceType: row.workplace_type ?? null,
      employmentType: text(row.employment_type_text) || null, postingDate: null, closingDate: nativeDate(row.deadline_at).raw,
      jobDescription: description, sourceUrl: roleUrl, nativeChannel: 'field',
      sourceCountryScopeUnresolved: country === null, sourceDetailComplete: Boolean(description) }
  })
}

function readCorporatePublisher(html) {
  const metas = activeHead(html).metas
  for (const [property, content] of [['og:url', CORPORATE_JOBS_URL], ['og:title', 'Current Openings'], ['og:site_name', COMPANY],
    ['og:description', 'Take a look at the current openings at ' + COMPANY]]) {
    const entries = metas.filter(item => item.property === property)
    requireEvidence(entries.length === 1 && entries[0].content === content, 'Missing Neptune BambooHR board identity')
  }
}

function readCorporateRoster(body) {
  const payload = jsonPayload(body, 'BambooHR vacancies')
  requireEvidence(Array.isArray(payload?.result) && Number.isSafeInteger(payload.meta?.totalCount)
    && payload.meta.totalCount === payload.result.length && Object.keys(payload).length === 2
    && Object.keys(payload.meta).length === 1, 'BambooHR reported an unknown or incomplete vacancy list')
  const ids = new Set()
  return payload.result.map(row => {
    const jobId = id(row?.id)
    const title = text(row?.jobOpeningName)
    requireEvidence(jobId && title && !ids.has(jobId), 'Invalid or duplicate public BambooHR vacancy identity')
    ids.add(jobId)
    return { jobId, title, locationType: String(row.locationType ?? ''),
      isRemote: row.isRemote === true, atsCountry: nativeCountryName(row.atsLocation?.country) }
  })
}

function explicitRemoteWorksite(html) {
  const page = readNativeDocument(html)
  const found = new Set()
  for (const node of page.nodes(node => ['p', 'li', 'div', 'h3', 'h4'].includes(node.tag))) {
    const match = /^Location\s*:\s*([^,]+?)\s*,?\s+Remote\b/i.exec(text(page.text(node)))
    if (match) found.add(nativeCountryName(match[1].trim().replace(/^U\.S\.$/i, 'US')))
  }
  return found.size === 1 ? [...found][0] : null
}

function readCorporateRole(body, row) {
  const opening = jsonPayload(body, 'BambooHR role')?.result?.jobOpening
  const roleUrl = CORPORATE_JOBS_URL + '/' + row.jobId
  requireEvidence(opening?.jobOpeningStatus === 'Open' && text(opening.jobOpeningName) === row.title
    && opening.jobOpeningShareUrl === roleUrl && String(opening.locationType ?? '') === row.locationType,
  'BambooHR role does not match the active corporate vacancy')
  const description = extractActiveDescription(opening.description)
  const remote = row.isRemote || row.locationType === '1'
  const currentCountry = nativeCountryName(opening.atsLocation?.country)
  const scope = remote
    ? explicitRemoteWorksite(opening.description)
    : ['0', '2'].includes(row.locationType) ? nativeCountryName(opening.location?.country) ?? currentCountry : null
  const country = row.atsCountry && currentCountry === row.atsCountry && scope === currentCountry ? scope : null
  const city = !remote && country ? text(opening.location?.city || opening.atsLocation?.city) || null : null
  return { jobId: row.jobId, title: row.title, department: text(opening.departmentLabel) || null,
    nativeChannel: 'corporate', country, city, location: country ? [city, country].filter(Boolean).join(', ') : null,
    sourceCountryScopeUnresolved: country === null, nativeAtsCountry: currentCountry,
    sourceDetailComplete: Boolean(description), jobDescription: description, sourceUrl: roleUrl,
    employmentType: text(opening.employmentStatusLabel) || null, remoteStatus: remote ? 'Remote' : null,
    postingDate: nativeDate(opening.datePosted).raw, closingDate: null }
}

const signature = rows => JSON.stringify([...rows].sort((a, b) => a.jobId.localeCompare(b.jobId)))
const allowed = (url, kind) => kind === 'html'
  ? [FIELD_JOBS_HANDOFF_URL, CORPORATE_JOBS_URL].includes(url)
  : kind === 'json' && ([FIELD_LIST_URL, CORPORATE_LIST_URL].includes(url)
    || /^https:\/\/neptuneretailsolutions\.bamboohr\.com\/careers\/[1-9]\d{0,14}\/detail$/.test(url))

export async function runCurrentCareers(options = {}) {
  const reader = createCurrentNativeReader(options, { source: SOURCE, admitted: [[ABOUT_URL, 'html']], learnedURL: allowed })
  const audit = () => {
    const { receipts, decodedBytes } = reader.stats()
    return { source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false, decodedBytes,
      receipts: receipts.map(({ requestedUrl, finalUrl, status, bodyComplete, bytes, sha256 }) => ({ requestedUrl, finalUrl, status, bodyComplete, bytes, sha256 })) }
  }
  try {
    currentHandoffs((await reader.read(ABOUT_URL)).body)
    reader.allow(FIELD_JOBS_HANDOFF_URL, 'html')
    reader.allow(CORPORATE_JOBS_URL, 'html')
    const readField = async () => {
      const directory = readFieldDirectory((await reader.read(FIELD_JOBS_HANDOFF_URL)).body)
      reader.allow(FIELD_LIST_URL, 'json')
      return readFieldRoster((await reader.read(FIELD_LIST_URL)).body, directory)
    }
    const readCorporate = async () => {
      readCorporatePublisher((await reader.read(CORPORATE_JOBS_URL)).body)
      reader.allow(CORPORATE_LIST_URL, 'json')
      return readCorporateRoster((await reader.read(CORPORATE_LIST_URL)).body)
    }
    const field = await readField()
    const corporateRoster = await readCorporate()
    const corporate = []
    for (const row of corporateRoster) {
      const url = CORPORATE_JOBS_URL + '/' + row.jobId + '/detail'
      reader.allow(url, 'json')
      corporate.push(readCorporateRole((await reader.read(url)).body, row))
    }
    const closingField = await readField()
    const closingCorporate = await readCorporate()
    requireEvidence(signature(field) === signature(closingField) && signature(corporateRoster) === signature(closingCorporate),
      'Neptune hiring rosters changed during the current verification')
    reader.check()

    const now = (options.now ?? (() => new Date().toISOString()))()
    const jobs = [...field, ...corporate].map(row => ({
      ...row, source: SOURCE, company: COMPANY, sourceDescription: row.jobDescription, link: row.sourceUrl, applyUrl: row.sourceUrl,
      scrapedAt: now, sourceScopeComplete: false, sourceListingComplete: !row.sourceCountryScopeUnresolved, lifecycleCleanupAllowed: false,
    }))
    const holds = jobs.filter(job => job.sourceCountryScopeUnresolved).map(({ jobId, nativeChannel }) => ({ jobId, nativeChannel }))
    const observedIndia = jobs.filter(job => job.country === 'India').length
    const complete = !holds.length && jobs.every(job => job.sourceDetailComplete)
    attachInventoryEvidence(jobs, {
      status: complete ? (observedIndia ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
      surface: ABOUT_URL, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
      reportedTotal: null, indiaFacetCount: complete ? observedIndia : null, pagesFetched: 4, verifiedAt: now,
      reason: complete ? 'Current declared Neptune field and corporate vacancy scopes reconciled'
        : 'Current declared Neptune rosters reconciled; some role worksites or details remain unqualified',
    })
    attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows',
      observedRecordCount: jobs.length, observedVacancyCount: jobs.length, sourceScopeComplete: false,
      companyGlobalTotal: null, companyIndiaTotal: null })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {
      value: { ...audit(), observedFieldCount: field.length, observedCorporateCount: corporate.length, holds }, configurable: true,
    })
    return jobs
  } catch (error) {
    if (error && typeof error === 'object' && Object.isExtensible(error)) error.nativeCollectionEvidence = audit()
    throw error
  } finally {
    reader.close()
  }
}
