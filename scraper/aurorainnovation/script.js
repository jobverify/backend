import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { buildHttpError, composeAbortSignals } from '../../scraper-support/utils/fetch.js'
import { filterIndiaJobs } from '../../scraper-support/utils/indiaLocationFilter.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const SOURCE = 'aurorainnovation'
export const COMPANY = 'Aurora Innovation'
export const FIRST_PARTY_CAREERS_URL = 'https://aurora.tech/careers/'
export const JOBS_INDEX_URL = 'https://aurora.tech/api/jobs-index'
const INDIA = /\bindia\b|\bbengaluru\b|\bbangalore\b|\bhyderabad\b|\bpune\b|\bgurugram\b|\bgurgaon\b|\bmumbai\b|\bchennai\b|\bnoida\b|\bdelhi\b/i
// Native location labels use US city/state pairs. A generic remote flag grants no India eligibility.
const US_STATE = /,\s*(?:AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\s*$/
const FOREIGN = /\b(?:United States|USA|United Kingdom|Canada|Germany|Singapore|Australia|France|China|Japan)\b/i
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const ILLINOIS_LABEL = 'Remote - Illinois'
const ACCESS_LOCATION = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const text = value => typeof value === 'string' && value.trim().length > 0
const indiaLocation = value => INDIA.test(value) && filterIndiaJobs([{ location: value }]).length > 0 && !US_STATE.test(value) && !FOREIGN.test(value)
const fail = reason => { throw new Error(`[${SOURCE}] Invalid native jobs inventory: ${reason}`) }
const scopeFailure = reason => firstPartyFailure(SOURCE, reason, { failureKind: 'coverage_gap', sourceScopeComplete: false })

function nativeRecords(payload) {
  if (!payload || payload.error || payload.success === false || payload.ok === false
    || (Array.isArray(payload.errors) ? payload.errors.length > 0 : Boolean(payload.errors))
    || /^(?:error|failed|failure|unavailable)$/i.test(String(payload.status || ''))
    || Number(payload.statusCode) >= 400 || Number(payload.status) >= 400 || payload.hasMore === true || payload.nextCursor || payload.nextPage || !Array.isArray(payload.jobs)) fail('failed or paginated envelope')
  let index
  try { index = JSON.parse(payload.index) } catch { fail('missing native search index') }
  const records = payload.jobs
  if (!index || !Number.isInteger(index.documentCount) || index.documentCount !== records.length
    || !index.documentIds || typeof index.documentIds !== 'object' || Array.isArray(index.documentIds)) fail('search index count mismatch')
  const indexIds = new Set(Object.values(index.documentIds))
  if (Object.keys(index.documentIds).length !== records.length || indexIds.size !== records.length) fail('search index identities mismatch')
  if (!Array.isArray(payload.facets?.locations) || payload.facets.locations.some(value => !text(value))) fail('missing location facets')
  const identities = new Set()
  for (const record of records) {
    if (!record || !UUID.test(record.id) || identities.has(record.id) || !indexIds.has(record.id) || !text(record.title)) fail('missing or duplicate role identity/title')
    identities.add(record.id)
    let applyUrl
    try { applyUrl = new URL(record.applyLink) } catch { fail('invalid application URL') }
    if (applyUrl.origin !== 'https://aurora.tech' || applyUrl.pathname !== '/careers' || applyUrl.username || applyUrl.password
      || applyUrl.hash || applyUrl.searchParams.get('ashby_jid') !== record.id || [...applyUrl.searchParams].length !== 1) fail('foreign application identity')
    if (!Array.isArray(record.locations) || record.locations.some(value => !text(value) || !payload.facets.locations.includes(value))) fail('invalid location inventory')
    if (record.searchText != null && typeof record.searchText !== 'string') fail('invalid source content')
  }
  return records
}

function resultFor(records, { illinois = [], reads = [JOBS_INDEX_URL], now } = {}) {
  const roleProofs = new Set(illinois.map(role => role.id))
  const scopeComplete = records.every(record => record.locations.length > 0 && record.locations.every(value => {
    const foreign = US_STATE.test(value) || FOREIGN.test(value) || value === ILLINOIS_LABEL && roleProofs.has(record.id)
    return indiaLocation(value) || foreign && !INDIA.test(value)
  }))
  const verifiedAt = typeof now === 'function' ? now() : now ?? new Date().toISOString()
  const jobs = records.flatMap(record => {
    const location = record.locations.find(indiaLocation)
    if (!location) return []
    return [{
      title: record.title.trim(), source: SOURCE, company: COMPANY, jobId: record.id,
      requisitionId: record.jobId || record.id, department: record.category || null,
      location, country: 'India', employmentType: record.employmentType || null,
      sourceUrl: new URL(record.id, FIRST_PARTY_CAREERS_URL).href, applyUrl: record.applyLink, link: record.applyLink,
      postingDate: record.publishedDate || null, jobDescription: text(record.searchText) ? record.searchText.trim() : null,
      scrapedAt: verifiedAt, lifecycleCleanupAllowed: false,
    }]
  })
  const complete = scopeComplete && jobs.every(job => text(job.jobDescription))
  if (!complete) for (const job of jobs) job.sourceListingComplete = false
  const observation = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: records.length, observedVacancyCount: records.length,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null }
  attachSourceObservationEvidence(jobs, observation)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...observation,
    nativeRecords: records, illinoisRoleProofs: illinois, openingClosingMatched: reads.length > 1, publicRequests: reads, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, {
    status: complete ? records.length ? 'complete-inventory' : 'verified-empty' : 'discovery-only',
    surface: JOBS_INDEX_URL, firstParty: true, listingComplete: complete, pagesFetched: reads.length,
    reportedTotal: records.length, indiaFacetCount: scopeComplete ? jobs.length : null, verifiedAt, lifecycleCleanupAllowed: false,
    reason: complete ? 'official-jobs-index-identities-and-native-document-count-reconciled'
      : !scopeComplete ? 'native-location-scope-unresolved' : 'selected-role-description-unavailable',
  })
}

function publisherDocument(html, url) {
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (canonicals.length !== 1 || canonicals[0].attrs.href !== url || document.nodes(node => node.tag === 'base').length) {
    throw scopeFailure('Current Aurora publisher identity changed')
  }
  return document
}

function verifyCareersPublisher(html) {
  const document = publisherDocument(html, FIRST_PARTY_CAREERS_URL)
  const titles = activeHead(html).titles
  const board = document.nodes(node => node.tag === 'section' && node.attrs.id === 'opportunities' && document.hasClass(node, 'section-job-board'))
  const modules = document.nodes(node => node.tag === 'script' && node.attrs.type === 'module' && /^\/_nuxt\/[A-Za-z0-9_-]+\.js$/.test(node.attrs.src || ''))
  if (titles.length !== 1 || titles[0] !== 'Careers' || board.length !== 1 || modules.length !== 1) {
    throw scopeFailure('Current Aurora careers publication changed')
  }
  return modules[0].attrs.src
}

function verifyIllinoisRole(html, record, url) {
  const document = publisherDocument(html, url)
  const content = document.nodes(node => document.hasClass(node, 'job__content'))
  if (content.length !== 1) throw scopeFailure('The Aurora Illinois role’s public body is unavailable')
  const headings = document.nodes(node => node.tag === 'h1' && document.hasClass(node, 'job__heading'), content[0])
  const metadata = document.nodes(node => node.tag === 'p' && document.hasClass(node, 'job__meta'), content[0])
  const labels = metadata.length === 1 ? document.nodes(node => node.tag === 'span', metadata[0]).map(document.text) : []
  const titles = activeHead(html).titles
  if (titles.length !== 1 || !titles[0].startsWith(record.title.trim()) || !titles[0].endsWith('| Aurora Innovation')
    || headings.length !== 1 || document.text(headings[0]) !== record.title.trim()
    || !isDeepStrictEqual(labels, [record.category, ILLINOIS_LABEL]) || record.isRemote !== true) {
    throw scopeFailure('The Aurora role did not confirm the published Illinois worksite')
  }
  return { id: record.id, title: record.title, roleUrl: url, authoredWorksite: ILLINOIS_LABEL, country: 'United States' }
}

async function collectCurrent(options) {
  const request = options.fetchImpl ?? globalThis.fetch
  const allowed = new Set([FIRST_PARTY_CAREERS_URL, JOBS_INDEX_URL])
  const reads = []
  const transport = createBoundedPublicCareerTransport({ source: SOURCE, timeoutMs: options.timeoutMs ?? 60000,
    signal: options.signal, requestIntervalMs: options.requestIntervalMs,
    allowedURL: (url, method) => method === 'GET' && allowed.has(url), fetchImpl: async (url, init) => {
      const response = await request(url, { ...init, cache: 'no-store' })
      if (response.status === 202 || response.status === 423 || response.headers.get('x-vercel-mitigated') === 'challenge'
        || ACCESS_LOCATION.test(response.headers.get('location') ?? '')) {
        const error = buildHttpError(response, url)
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        throw Object.assign(error, { abortRetries: true, softFailure: true, upstreamOutage: true,
          failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false })
      }
      return response
    } })
  const read = async (url, kind = 'html') => {
    const original = await (kind === 'json' ? transport.fetchJson(url) : transport.fetchText(url))
    reads.push(url)
    return original
  }
  const snapshot = async () => {
    const module = verifyCareersPublisher(await read(FIRST_PARTY_CAREERS_URL))
    const payload = await read(JOBS_INDEX_URL, 'json')
    const records = nativeRecords(payload)
    const illinois = []
    for (const record of records.filter(row => row.locations.includes(ILLINOIS_LABEL))) {
      const url = new URL(record.id, FIRST_PARTY_CAREERS_URL).href
      allowed.add(url)
      illinois.push(verifyIllinoisRole(await read(url), record, url))
    }
    return { module, payload, records, illinois }
  }
  try {
    const opening = await snapshot(), closing = await snapshot()
    transport.signal.throwIfAborted()
    if (!isDeepStrictEqual(opening, closing)) throw scopeFailure('Opening and closing Aurora index or worksite evidence changed')
    return resultFor(closing.records, { illinois: closing.illinois, reads, now: options.now })
  } finally {
    transport.close()
  }
}

export const createAuroraInnovationScraper = () => ({
  async run(options = {}) {
    const { fetchJson, fetchImpl, signal, timeoutMs = 20000 } = options
    if (!Number.isInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 60000) throw new Error('Aurora timeoutMs must be between 1 and 60000')
    if (!fetchJson || fetchImpl) return collectCurrent(options)
    const requestSignal = composeAbortSignals(signal, AbortSignal.timeout(timeoutMs))
    requestSignal.throwIfAborted()
    const payload = await fetchJson(JOBS_INDEX_URL, { signal: requestSignal, timeoutMs, attempts: 1, label: SOURCE })
    requestSignal.throwIfAborted()
    return resultFor(nativeRecords(payload), { now: options.now })
  },
})
export const run = async (options = {}) => createAuroraInnovationScraper().run(options)

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isDirectExecution) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
