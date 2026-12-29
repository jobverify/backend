import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { readNativeListing, readNativePosting } from '../../scraper-support/native-sources/publicRmkRoleSources.js'
import { readRmkLocationCountry, verifyRmkCompanyToken } from '../../scraper-support/shared/successFactorsRmk.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'

export const CAREERS_URL = 'https://corporate.exxonmobil.com/careers'
export const BOARD_URL = 'https://jobs.exxonmobil.com/'
export const INDIA_SEARCH_URL = BOARD_URL + 'search/?createNewAlert=false&q=&locationsearch=India'
const SEARCH_PATH = '/search/'
const rolePath = /^\/ExxonMobil\/job\/[^/]+\/[1-9]\d*\/$/
const source = 'exxonmobil'
const company = 'ExxonMobil'
const requestLimit = 224
const sourceTimeoutCeilingMs = 270000
const postingDay = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric',
})

const profile = {
  source, company, companyDomain: 'corporate.exxonmobil.com', origin: new URL(BOARD_URL).origin,
  primaryURL: CAREERS_URL, searchURL: INDIA_SEARCH_URL, rolePath: '/ExxonMobil/job/', companyToken: 'exxonmobilP',
  kind: 'table', nativeEmployer: company, schemaEmployers: [company], jobIDField: null,
  identityPolicy: 'public-url-and-application', classicPresentation: true, rangePagination: true,
  tableQuery: {
    initial: { createNewAlert: 'false', q: '', locationsearch: 'India' },
    continuation: { q: '', locationsearch: 'India' },
  },
  tableHeaders: {
    hdrTitle: 'Job title', hdrLocation: 'Location', hdrDepartment: 'Career fields',
    hdrShifttype: 'Job type', hdrDate: 'Post date',
  },
  readScalarIndustry: true,
  extraCareerFields: { customfield1: { labels: ['Company Name'], output: 'sourceNativePostingCompany' } },
}

const fail = (message, fields) => firstPartyFailure(source, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
})

function admitBoardPage(value, kind) {
  const url = new URL(value)
  if (kind !== 'html' || url.origin !== profile.origin) return false
  if (rolePath.test(url.pathname)) return !url.search
  const params = [...url.searchParams.entries()]
  return url.pathname === SEARCH_PATH && params.length === 3 && url.searchParams.get('q') === ''
    && url.searchParams.get('locationsearch') === 'India' && /^[1-9]\d*$/.test(url.searchParams.get('startrow') ?? '')
}

const declaredAt = (node, from, to) => typeof node.attrs.href === 'string' && URL.canParse(node.attrs.href, from)
  && new URL(node.attrs.href, from).href === to

function verifyAccess(page) {
  if (activeHead(page.body).titles.some(title => /^(?:access denied|security verification|just a moment|verify you are human|checking your browser|captcha)\b/i.test(title))) {
    throw fail('Public career publisher returned an access challenge', {
      failureKind: 'blocked_or_access_denied', upstreamOutage: true,
      httpStatus: page.status, responseUrl: page.url, accessChallenge: true,
    })
  }
  return page
}

async function verifyBinding(reader) {
  const career = verifyAccess(await reader.read(CAREERS_URL))
  const doc = readNativeDocument(career.body)
  if (!activeHead(career.body).titles.includes('Career opportunities | ExxonMobil')
    || !doc.nodes(node => node.tag === 'a' && declaredAt(node, CAREERS_URL, BOARD_URL)
      && /^(?:job openings|search open positions)$/i.test(doc.text(node))).length) {
    throw fail('Current ExxonMobil Careers no longer declares the reviewed public jobs board')
  }
  const board = verifyAccess(await reader.read(BOARD_URL))
  try { verifyRmkCompanyToken(board.body, profile) } catch (cause) {
    throw fail('Published board no longer identifies the reviewed ExxonMobil tenant', { cause })
  }
  const menu = readNativeDocument(board.body)
  const searches = menu.nodes(node => node.tag === 'form' && String(node.attrs.method).toLowerCase() === 'get'
    && node.attrs.action === SEARCH_PATH)
  const admission = searches.some(form => {
    const inputs = menu.nodes(node => node.tag === 'input' && node.attrs.name, form)
    return inputs.length === 3 && inputs.some(node => node.attrs.name === 'createNewAlert' && node.attrs.value === 'false')
      && inputs.some(node => node.attrs.name === 'q' && node.attrs.type === 'text')
      && inputs.some(node => node.attrs.name === 'locationsearch' && node.attrs.type === 'text')
  })
  if (!admission) throw fail('Current board no longer declares the reviewed read-only vacancy search')
}

const tableValue = (row, name) => row.sourceNativeTableFields.find(field => field.header === name)?.text ?? null
const rowFingerprint = row => JSON.stringify([row.title, row.sourceUrl, row.nativeLocationLabels,
  row.expectedLocationCount, row.nativeDepartment, tableValue(row, 'hdrShifttype'), tableValue(row, 'hdrDate')])

async function readInventory(reader) {
  let url = INDIA_SEARCH_URL, prior = null
  const rows = new Map()
  while (url) {
    if ((prior?.pageNumber ?? 0) >= 28) throw fail('Public India search exceeds the pagination boundary')
    const page = verifyAccess(await reader.read(url))
    let model
    try { model = readNativeListing(page.body, url, prior, profile) } catch (cause) {
      throw fail(cause.message, { cause, failureKind: 'surface_drift_or_fail_closed' })
    }
    for (const row of model.rows) {
      if (rows.has(row.jobId)) throw fail('Duplicate vacancy in current India search')
      rows.set(row.jobId, row)
    }
    prior = model.model
    url = model.nextURL
    if (url) reader.allow(url, 'html')
  }
  if (rows.size !== prior.total) throw fail('Current India search did not reconcile to its reported result count')
  return { rows: [...rows.values()], pages: prior.pageNumber,
    fingerprints: new Map([...rows].map(([id, row]) => [id, rowFingerprint(row)])) }
}

function possiblyIndia(row) {
  if (row.expectedLocationCount > 1) return true
  try { return readRmkLocationCountry(row.nativeLocations[0]) === 'IN' } catch { return true }
}

async function inspectPosting(reader, row, now) {
  reader.allow(row.sourceUrl, 'html')
  let page
  try { page = await reader.read(row.sourceUrl) } catch (error) {
    if (error.httpStatus === 404 || error.status === 404) return { reason: 'native-detail-missing' }
    throw error
  }
  verifyAccess(page)
  const doc = readNativeDocument(page.body)
  const links = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (links.length !== 1 || !declaredAt(links[0], row.sourceUrl, row.sourceUrl)) return { reason: 'native-canonical-mismatch' }
  let job
  try {
    // The search table labels career fields. The posting has no equivalent department field.
    job = readNativePosting(page.body, { ...row, nativeDepartment: null }, now, profile)
  } catch {
    return { reason: 'native-detail-contract-unqualified' }
  }
  if (!job.sourceNativeDetailQualified || job.sourceNativeValidityExpired || job.sourceNativeValidityUnresolved
    || job.sourceNativePostingCompany !== job.sourceNativeSchemaEmployer || !job.postingDate
    || Date.parse(job.postingDate) > Date.parse(now) || postingDay.format(new Date(job.postingDate)) !== tableValue(row, 'hdrDate')
    || !hasSourceDescription({ jobDescription: job.jobDescription })) return { reason: 'native-detail-evidence-unqualified' }
  if (!job.sourceIndiaWorksiteQualified || job.sourceCountryScopeUnresolved || job.country !== 'India') {
    return { reason: 'native-india-worksite-unqualified' }
  }
  return { job: { ...job, sourceNativeListing: row, department: row.nativeDepartment,
    sourceNativeCareerField: row.nativeDepartment, sourceNativeJobTypeLabel: tableValue(row, 'hdrShifttype'),
    sourceCurrentNativePostingIdentityQualified: true, stableAcrossListingPhases: true } }
}

export async function runCurrentExxonMobil(options = {}) {
  const started = performance.now()
  const observedAt = options.now?.() ?? new Date().toISOString()
  if (!Number.isFinite(Date.parse(observedAt))) throw fail('Invalid observation clock')
  if (options.maxDetails != null && (!Number.isSafeInteger(options.maxDetails) || options.maxDetails < 0)) {
    throw new RangeError('Invalid native detail cap')
  }
  const sourceTimeoutMs = options.sourceTimeoutMs ?? sourceTimeoutCeilingMs
  const nativeReader = createCurrentNativeReader({ ...options, sourceTimeoutMs }, {
    source, requestLimit, sourceTimeoutCeilingMs,
    admitted: [CAREERS_URL, BOARD_URL, INDIA_SEARCH_URL].map(url => [url, 'html']),
    learnedURL: admitBoardPage,
  })
  let retriedPreResponseTimeout = false
  const reader = { ...nativeReader, async read(url) {
    try { return await nativeReader.read(url) } catch (error) {
      if (retriedPreResponseTimeout || error.name !== 'TimeoutError') throw error
      const last = nativeReader.stats().receipts.at(-1)
      if (last?.requestedUrl !== url || last.status !== null) throw error
      nativeReader.check()
      retriedPreResponseTimeout = true
      return nativeReader.read(url)
    }
  } }
  const audit = (fields = {}) => {
    const { requests, decodedBytes, receipts } = reader.stats()
    return { source, requests, decodedBytes, retriedPreResponseTimeout,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      originalResponses: receipts.map(({ requestedUrl, finalUrl, status, bytes, sha256 }) =>
        ({ url: requestedUrl, finalUrl, status, bytes, sha256 })), ...fields }
  }
  try {
    await verifyBinding(reader)
    const opening = await readInventory(reader)
    const candidates = opening.rows.filter(possiblyIndia).sort((left, right) =>
      (Date.parse(tableValue(right, 'hdrDate')) || 0) - (Date.parse(tableValue(left, 'hdrDate')) || 0))
    const detailLimit = Math.min(options.maxDetails ?? requestLimit, requestLimit - 2 * (opening.pages + 2) - 1)
    const detailDeadline = started + sourceTimeoutMs - 20000
    const observedJobs = [], held = {}
    let inspected = 0
    for (const row of candidates.slice(0, detailLimit)) {
      if (performance.now() >= detailDeadline) break
      const { job, reason } = await inspectPosting(reader, row, observedAt)
      inspected++
      if (job) observedJobs.push(job)
      else held[reason] = (held[reason] ?? 0) + 1
    }
    const closing = await readInventory(reader)
    await verifyBinding(reader)
    reader.check()
    const reconciledIds = new Set(opening.rows.filter(row => opening.fingerprints.get(row.jobId)
      === closing.fingerprints.get(row.jobId)).map(row => row.jobId))
    if (!reconciledIds.size && (opening.rows.length || closing.rows.length)) {
      throw fail('Current India search has no matching vacancies across verification passes')
    }
    const jobs = observedJobs.filter(job => reconciledIds.has(job.jobId))
    const changedJobs = observedJobs.length - jobs.length
    if (changedJobs) held['native-roster-identity-changed'] = changedJobs
    const evidence = audit({ selectedSearchRecordCount: opening.rows.length, closingSearchRecordCount: closing.rows.length,
      reconciledSearchRecordCount: reconciledIds.size, candidateDetailCount: candidates.length,
      inspectedDetailCount: inspected, uninspectedDetailCount: candidates.length - inspected,
      qualifiedIndiaCount: jobs.length, heldReasonCounts: held })
    attachSourceObservationEvidence(jobs, { source, recordKind: 'vacancy-rows', observedRecordCount: opening.rows.length,
      observedVacancyCount: opening.rows.length, vacancyScope: 'selected-native-india-search', sourceScopeComplete: false })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      ...jobs.nativeCollectionEvidence, ...evidence,
    } })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', firstParty: true, surface: INDIA_SEARCH_URL,
      listingComplete: false, pagesFetched: evidence.requests, lifecycleCleanupAllowed: false, verifiedAt: observedAt,
      reason: 'current-exxonmobil-india-search-matched-native-postings-wider-inventory-unverified' })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', { configurable: true, value: audit() })
    }
    throw error
  } finally {
    reader.close()
  }
}
