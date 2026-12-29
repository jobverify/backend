import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { readJobPosting } from '../../scraper-support/native-sources/jobPostingData.js'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, decodeNativeEntities, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { hasNativeIndiaLocation } from '../../scraper-support/utils/greenhouseLocations.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createRecruitmentObservationAccounting } from '../../scraper-support/utils/recruitmentObservationAccounting.js'

export const SOURCE = 'matchgroup'
export const COMPANY = 'Match Group'
export const CAREERS = 'https://mtch.com/careers/'
export const BOARD = 'https://jobs.lever.co/matchgroup'
export const API = 'https://api.lever.co/v0/postings/matchgroup?mode=json'
const departmentQuery = 'department=Match%20Group'
export const SELECTED_BOARD = `${BOARD}?${departmentQuery}`
export const SELECTED_API = `${API}&${departmentQuery}`

const publicId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const challenge = /^(?:Just a moment|Access denied|Request blocked|Forbidden|Attention required|Verify (?:that )?you are human)/i
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const heading = value => clean(decodeNativeEntities(value ?? ''))
const byId = (left, right) => left.id.localeCompare(right.id)
const nativeCode = value => typeof value === 'string' && /^[A-Z]{2}$/.test(value) && nativeCountryName(value) ? value : null
const listingURLs = [CAREERS, BOARD, SELECTED_BOARD, API, SELECTED_API]

function requireCurrent(condition, message, fields) {
  if (!condition) throw Object.assign(new Error(`Match Group Careers: ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, ...fields,
  })
}

function checkEmployer(html) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const handoffs = doc.nodes(node => node.tag === 'a' && doc.text(node) === 'Join our Team')
  requireCurrent(isDeepStrictEqual(activeHead(html).titles, ['Careers | Match Group']) && canonical.length === 1
    && canonical[0].attrs.href === CAREERS && !doc.nodes(node => node.tag === 'base').length
    && handoffs.length === 1 && handoffs[0].attrs.href === BOARD,
  'the exact corporate careers site no longer declares this public board')
}

function readBoard(html, selected = false) {
  const doc = readNativeDocument(html)
  const filters = doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'group-link') && doc.text(node) === COMPANY)
  requireCurrent(isDeepStrictEqual(activeHead(html).titles, [COMPANY]) && !doc.nodes(node => node.tag === 'base').length
    && filters.length === 1 && filters[0].attrs.href === `?${departmentQuery}` && doc.hasClass(filters[0], 'selected') === selected,
  'the public board does not declare the expected Match Group department selection')
  const groups = doc.nodes(node => doc.hasClass(node, 'postings-group'))
  let department = null
  const cards = []
  for (const group of groups) {
    const sections = group.children.filter(node => typeof node !== 'string' && doc.hasClass(node, 'large-category-header'))
    const teams = doc.nodes(node => doc.hasClass(node, 'posting-category-title'), group).map(doc.text)
    requireCurrent(sections.length <= 1 && teams.length === 1, 'a public listing group has no unique department and team context')
    if (sections.length) department = doc.text(sections[0])
    requireCurrent(department && (!selected || department === COMPANY), 'an unrelated employer group appeared inside the parent selection')
    for (const card of doc.nodes(node => doc.hasClass(node, 'posting'), group)) {
      const id = card.attrs['data-qa-posting-id']
      const titleLinks = doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'posting-title'), card)
      const titles = doc.nodes(node => node.tag === 'h5', titleLinks[0]).map(doc.text)
      const places = doc.nodes(node => doc.hasClass(node, 'location'), card).map(doc.text)
      requireCurrent(publicId.test(id) && titleLinks.length === 1 && titleLinks[0].attrs.href === `${BOARD}/${id}`
        && titles.length === 1 && clean(titles[0]) && places.length === 1 && clean(places[0]),
      'a public card lacks its exact posting, role title or displayed worksite')
      cards.push({ id, department, team: teams[0], title: clean(titles[0]), places: clean(places[0]) })
    }
  }
  requireCurrent(cards.length > 0 && cards.length === doc.nodes(node => doc.hasClass(node, 'posting')).length
    && new Set(cards.map(card => card.id)).size === cards.length, 'unattributed or repeated public job cards')
  return cards.sort(byId)
}

function readRoster(body, selected = false) {
  let rows
  try { rows = JSON.parse(body) } catch { requireCurrent(false, 'the public roster response is not JSON') }
  requireCurrent(Array.isArray(rows) && rows.length <= 1000, 'the native roster is not a bounded public postings array')
  requireCurrent(rows.every(row => typeof row?.id === 'string' && publicId.test(row.id) && row.hostedUrl === `${BOARD}/${row.id}`
    && clean(row.text) && clean(row.categories?.department) && clean(row.categories.team) && clean(row.categories.location)
    && Array.isArray(row.categories.allLocations) && row.categories.allLocations.length > 0
    && row.categories.allLocations.every(clean) && row.categories.allLocations.includes(row.categories.location)
    && (!selected || row.categories.department === COMPANY)), 'a native posting lacks its exact account, department or worksite')
  requireCurrent(new Set(rows.map(row => row.id)).size === rows.length, 'the native roster repeats a posting ID')
  return rows.sort(byId)
}

function reconcile(cards, rows, selected = false) {
  const byPosting = new Map(rows.map(row => [row.id, row]))
  requireCurrent(cards.length === rows.length && cards.every(card => {
    const row = byPosting.get(card.id)
    return row && card.department === row.categories.department && card.team === row.categories.team && card.title === clean(row.text)
      && (!selected || card.places === row.categories.allLocations.map(clean).join(' / '))
  }), 'the public cards and native roster disagree on the posting identity, title, department or selected worksite')
}

function verifyRole(html, row) {
  const doc = readNativeDocument(html), details = readJobPosting(html)
  const posting = details.candidate?.model
  const originalURL = doc.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:url').map(node => node.attrs.content)
  const hero = doc.nodes(node => doc.hasClass(node, 'posting-headline'))
  const roleTitle = hero.length === 1 && doc.nodes(node => node.tag === 'h2', hero[0]).map(doc.text)
  const roleDepartment = hero.length === 1 && doc.nodes(node => doc.hasClass(node, 'department'), hero[0]).map(doc.text)
  const rolePlace = hero.length === 1 && doc.nodes(node => doc.hasClass(node, 'location'), hero[0]).map(doc.text)
  const roleType = hero.length === 1 && doc.nodes(node => doc.hasClass(node, 'workplaceTypes'), hero[0]).map(doc.text)
  const schemaLocations = Array.isArray(posting?.jobLocation) ? posting.jobLocation : [posting?.jobLocation]
  const description = extractActiveDescription(posting?.description)
  requireCurrent(isDeepStrictEqual(originalURL, [row.hostedUrl]) && isDeepStrictEqual(roleTitle, [clean(row.text)])
    && roleDepartment?.length === 1 && roleDepartment[0].replace(/\s*\/$/, '') === `${COMPANY} – ${row.categories.team}`
    && isDeepStrictEqual(rolePlace, [row.categories.allLocations.map(clean).join(' / ')])
    && roleType?.length === 1 && roleType[0].toLowerCase() === row.workplaceType
    && details.candidates.length === 1 && details.errors.length === 0 && posting?.hiringOrganization?.name === COMPANY
    && heading(posting.title) === clean(row.text) && description && /^\d{4}-\d{2}-\d{2}$/.test(posting.datePosted)
    && !posting.applicantLocationRequirements && posting.jobLocationType !== 'TELECOMMUTE'
    && isDeepStrictEqual(new Set(schemaLocations.map(value => clean(value?.address?.addressLocality))), new Set(row.categories.allLocations.map(clean))),
  'the public role page does not corroborate its exact employer, role and published workplaces')
  return { id: row.id, description, date: posting.datePosted, schemaLocations: schemaLocations.map(value => ({
    label: clean(value.address.addressLocality), country: value.address.addressCountry ?? null,
  })) }
}

function qualifyWorksites(all, cards, selected) {
  const primary = new Map()
  const posted = new Map(cards.map(card => [card.id, card.places]))
  for (const row of all) {
    const place = clean(row.categories.location), code = nativeCode(row.country)
    if (!code || posted.get(row.id) !== row.categories.allLocations.map(clean).join(' / ')) continue
    if (!primary.has(place)) primary.set(place, new Map())
    const countries = primary.get(place)
    if (!countries.has(code)) countries.set(code, [])
    countries.get(code).push(row.id)
  }
  return selected.map(row => {
    requireCurrent(['hybrid', 'onsite'].includes(row.workplaceType) && nativeCode(row.country),
      'a selected Match Group posting lacks a bounded office location')
    const places = row.categories.allLocations.map(clean).map(label => {
      const observed = primary.get(label)
      requireCurrent(observed?.size === 1, 'an alternate worksite lacks a corroborated native country')
      const [[country, publishedIds]] = observed
      requireCurrent((label !== clean(row.categories.location) || country === row.country)
        && (!hasNativeIndiaLocation(label) || country === 'IN'), 'a selected native place contradicts its country')
      return { label, country, publishedIds }
    })
    requireCurrent(new Set(places.map(place => place.label)).size === places.length, 'a selected posting repeats a published worksite')
    return { id: row.id, places, selectedIndia: places.some(place => place.country === 'IN') }
  })
}

export async function runCurrentMatchGroup({ signal: caller, sourceTimeoutMs = 90000, fetchImpl = globalThis.fetch, transport } = {}) {
  caller?.throwIfAborted()
  requireCurrent(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'invalid source deadline')
  const signal = AbortSignal.any([...(caller ? [caller] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const permitted = new Set(listingURLs)
  const receipts = [], expectedType = url => url.startsWith(API) ? 'application/json' : 'text/html'
  let lastStarted = 0
  const native = transport || createHTMLTransport({ validateURL: url => requireCurrent(permitted.has(url), 'unapproved public URL'),
    expectedContentType: expectedType }, { signal, fetchImpl: async (url, init) => {
    const wait = 500 - (Date.now() - lastStarted)
    if (wait > 0) await delay(wait, undefined, { signal: init.signal })
    lastStarted = Date.now()
    const reply = await fetchImpl(url, { ...init, cache: 'no-store' })
    try { await requireNativeHttpResponse(reply, url, { context: 'Match Group Careers', signal: init.signal, callerSignal: caller }) }
    catch (error) {
      receipts.push({ url, finalUrl: reply.url, status: reply.status, bodyComplete: false })
      throw error
    }
    return reply
  } })

  async function read(url) {
    signal.throwIfAborted()
    requireCurrent(permitted.has(url), 'the requested URL was not declared by the public source')
    const packet = await native(url, { signal, method: 'GET', credentials: 'omit', redirect: 'manual' })
    const receipt = { url, finalUrl: packet?.url, status: packet?.status, completedAt: packet?.completedAt, bodyComplete: false }
    receipts.push(receipt)
    requireCurrent(packet?.url === url && packet.bodyComplete === true && packet.headers && packet.body instanceof Uint8Array,
      'the original public response has an invalid identity or stream')
    await requireNativeHttpResponse({ url, status: packet.status, headers: new Headers(packet.headers) }, url,
      { context: 'Match Group Careers', signal, callerSignal: caller })
    requireCurrent(packet.headers['content-type']?.split(';')[0].trim().toLowerCase() === expectedType(url) && packet.body.length,
      'the current public response type or content changed')
    const body = new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
    requireCurrent(expectedType(url) !== 'text/html' || !activeHead(body).titles.some(title => challenge.test(title)),
      'the public source returned an active access challenge', { httpStatus: packet.status, requestedUrl: url,
        failureKind: 'blocked_or_access_denied', accessChallenge: true, upstreamOutage: true })
    Object.assign(receipt, { bodyComplete: true, bytes: packet.body.length, sha256: createHash('sha256').update(packet.body).digest('hex') })
    return body
  }

  async function snapshot() {
    checkEmployer(await read(CAREERS))
    const board = readBoard(await read(BOARD))
    const selectedBoard = readBoard(await read(SELECTED_BOARD), true)
    const roster = readRoster(await read(API))
    const selected = readRoster(await read(SELECTED_API), true)
    reconcile(board, roster)
    reconcile(selectedBoard, selected, true)
    requireCurrent(isDeepStrictEqual(roster.filter(row => row.categories.department === COMPANY), selected)
      && isDeepStrictEqual(board.filter(card => card.department === COMPANY), selectedBoard),
    'the complete account and exact parent-department results disagree')
    const worksites = qualifyWorksites(roster, board, selected)
    const proofs = new Map(worksites.map(item => [item.id, item]))
    const detailRows = selected.filter(row => row.categories.allLocations.length > 1 || proofs.get(row.id).selectedIndia)
    requireCurrent(detailRows.length <= 24, 'the exact role scope exceeds its detail validation limit')
    const details = []
    for (const row of detailRows) {
      permitted.add(row.hostedUrl)
      const detail = verifyRole(await read(row.hostedUrl), row)
      const published = proofs.get(row.id).places
      requireCurrent(detail.schemaLocations.every(place => !place.country || nativeCountryName(place.country) ===
        nativeCountryName(published.find(item => item.label === place.label)?.country)), 'a hosted worksite contradicts its native country')
      details.push(detail)
    }
    return { board, selectedBoard, roster, selected, worksites, details }
  }

  try {
    const opening = await snapshot(), closing = await snapshot()
    requireCurrent(isDeepStrictEqual(opening, closing), 'the public account, department or worksites changed during verification')
    const captures = receipts.map(receipt => Date.parse(receipt.completedAt))
    const earliest = Math.min(...captures), latest = Math.max(...captures)
    const dated = captures.every(Number.isFinite) && latest - earliest <= 120000 && latest <= Date.now()
    const verifiedAt = dated ? new Date(latest).toISOString() : null
    const details = new Map(closing.details.map(detail => [detail.id, detail]))
    const worksites = new Map(closing.worksites.map(item => [item.id, item]))
    const jobs = closing.selected.filter(row => worksites.get(row.id).selectedIndia).map(row => {
      const detail = details.get(row.id)
      const location = worksites.get(row.id).places.find(place => place.country === 'IN').label
      return { source: SOURCE, company: COMPANY, title: row.text, jobId: row.id, sourceUrl: row.hostedUrl, applyUrl: row.hostedUrl,
        country: 'India', location, department: row.categories.team, postingDate: detail.date, employmentType: row.categories.commitment,
        jobDescription: detail.description, sourceDescription: detail.description, sourceScopeComplete: false,
        sourceCompanyWideScopeComplete: false, sourceListingComplete: dated, lifecycleCleanupAllowed: false, scrapedAt: verifiedAt }
    })
    const accounting = createRecruitmentObservationAccounting(SOURCE)
    for (const row of closing.selected) accounting.observe({ scope: 'lever:matchgroup:parent', id: row.id, title: row.text, url: row.hostedUrl })
    accounting.attach(jobs)
    const departments = new Map()
    for (const row of closing.roster) departments.set(row.categories.department, 1 + (departments.get(row.categories.department) ?? 0))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...jobs.nativeCollectionEvidence,
      source: SOURCE, publicAccountPostingCount: closing.roster.length, parentPostingCount: closing.selected.length,
      otherDepartmentPostingCount: closing.roster.length - closing.selected.length, departmentCounts: Object.fromEntries(departments),
      selectedIndiaCount: jobs.length, exactRoleDetails: closing.details.length, worksites: closing.worksites,
      receipts, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
    } })
    const status = dated ? jobs.length ? 'complete-inventory' : 'verified-empty' : 'coverage-gap'
    return attachInventoryEvidence(jobs, { status, surface: SELECTED_BOARD, firstParty: true, listingComplete: dated,
      pagesFetched: receipts.length, reportedTotal: dated ? jobs.length : null, indiaFacetCount: dated ? jobs.length : null,
      verifiedAt, reason: dated ? 'match-group-company-department-and-india-worksites-reconciled' : 'native-capture-time-unavailable',
      lifecycleCleanupAllowed: false })
  } catch (error) {
    if (!caller?.aborted && error && Object.isExtensible(error)) error.nativeCollectionEvidence = { source: SOURCE, receipts,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false }
    throw error
  }
}
