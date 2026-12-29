import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { hasNativeIndiaLocation } from '../../scraper-support/utils/greenhouseLocations.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createRecruitmentObservationAccounting, isRecruitmentIntakeTitle } from '../../scraper-support/utils/recruitmentObservationAccounting.js'

export const SOURCE = 'santenpharmaceutical'
export const COMPANY = 'Santen Pharmaceutical'
export const CAREERS = 'https://www.santen.com/en/careers'
export const ASIA = 'https://www.santen.com/asia/careers'
export const ASIA_HANDOFF = 'https://www.santen.com/content/santen/global/en/careers.html'
export const ASIA_CANONICAL = 'https://www.santen.com/content/santen/global/en/careers'
export const BOARD = 'https://careers.smartrecruiters.com/Santen'
export const API = 'https://api.smartrecruiters.com/v1/companies/Santen/postings'

const widgetScript = 'https://static.smartrecruiters.com/job-widget/1.6.7/script/smart_widget.js'
const redirects = new Map([[ASIA_HANDOFF, ASIA_CANONICAL], [ASIA_CANONICAL, CAREERS]])
const publicJobUrl = /^https:\/\/jobs\.smartrecruiters\.com\/Santen\/([1-9]\d{14})(?:-[^/?#]+)?$/
const publicId = /^[1-9]\d{14}$/
const challengeTitle = /^(?:Just a moment|Access denied|Request blocked|Forbidden|Attention required|Verify (?:that )?you are human)/i
const countryNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
const pageSize = 100
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const byId = (left, right) => left.id.localeCompare(right.id)
const santen = value => value?.identifier === 'Santen' && value.name === 'Santen'
const intake = title => isRecruitmentIntakeTitle(title) || /[–—-]\s*Talent Pool Community$/i.test(clean(title))

function requireCurrent(condition, message, fields) {
  if (!condition) throw Object.assign(new Error(`Santen Careers: ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, ...fields,
  })
}

function publisher(html, url, title) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  requireCurrent(isDeepStrictEqual(activeHead(html).titles, [title]) && !doc.nodes(node => node.tag === 'base').length
    && (!url || canonical.length === 1 && canonical[0].attrs.href === url), 'the current publisher identity changed')
  return doc
}

function checkCareers(html) {
  const doc = publisher(html, CAREERS, 'Careers | Santen Pharmaceutical Co., Ltd.')
  const widgets = doc.nodes(node => node.tag === 'script' && doc.hasClass(node, 'job_widget'))
  const raw = /^\s*widget\(\s*(\{[\s\S]*\})\s*\);\s*$/.exec(widgets[0]?.raw || '')?.[1]
  let widget
  try { widget = JSON.parse(raw) } catch { requireCurrent(false, 'the declared public jobs widget is malformed') }
  requireCurrent(widgets.length === 1 && widget.company_code === 'Santen' && widget.jobAdType === 'PUBLIC'
    && widget.job_ad_url === 'https://jobs.smartrecruiters.com'
    && doc.nodes(node => node.tag === 'script' && node.attrs.src === widgetScript).length === 1
    && doc.nodes(node => node.tag === 'a' && node.attrs.href === BOARD && doc.text(node)).length === 1
    && doc.nodes(node => node.tag === 'option' && node.attrs.value === ASIA && doc.text(node) === 'Asia').length === 1,
  'the corporate public account or Asia option changed')
}

function checkAsia(html) {
  const doc = publisher(html, ASIA, 'Careers | Santen Asia')
  const jobLinks = doc.nodes(node => node.tag === 'a' && /browse our current job opportunities/i.test(doc.text(node)))
  const relativeHandoff = new URL(ASIA_HANDOFF).pathname
  requireCurrent(jobLinks.length > 0 && jobLinks.every(node => [ASIA_HANDOFF, relativeHandoff].includes(node.attrs.href)),
    'the regional careers inventory no longer refers to the corporate public account')
}

function boardCards(html) {
  const doc = publisher(html, null, 'Careers at Santen')
  requireCurrent(doc.nodes(node => node.tag === 'a' && doc.text(node) === 'Home Page'
    && [CAREERS, `${CAREERS}/`].includes(node.attrs.href)).length === 1,
  'the public board does not reciprocate the employer identity')
  const cards = doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'js-job-ad-link')).map(card => {
    const titles = doc.nodes(node => node.tag === 'h4' && doc.hasClass(node, 'job-title'), card)
    const places = doc.nodes(node => node.tag === 'li' && doc.hasClass(node, 'job-desc') && doc.text(node), card)
    const id = publicJobUrl.exec(card.attrs.href)?.[1]
    const title = titles.length === 1 && clean(doc.text(titles[0]))
    requireCurrent(id && title && places.length >= 1, 'a public board card lacks a posting ID, title or place')
    return { id, title, place: doc.text(places[0]), url: card.attrs.href }
  })
  requireCurrent(new Set(cards.map(card => card.id)).size === cards.length, 'the public board repeats a posting ID')
  return cards.sort(byId)
}

function readPage(html, offset) {
  let page
  try { page = JSON.parse(html) } catch { requireCurrent(false, 'the public roster response is not JSON') }
  requireCurrent(page?.offset === offset && page.limit === pageSize && Number.isSafeInteger(page.totalFound)
    && page.totalFound >= 0 && page.totalFound <= 1000 && Array.isArray(page.content)
    && page.content.length === Math.min(pageSize, Math.max(0, page.totalFound - offset)),
  'the native page size, offset or total does not reconcile')
  requireCurrent(page.content.every(row => typeof row?.id === 'string' && publicId.test(row.id)
    && clean(row.uuid) && santen(row.company) && row.visibility === 'PUBLIC' && row.ref === `${API}/${row.id}`
    && clean(row.name) && typeof row.location?.country === 'string' && /^[a-z]{2}$/.test(row.location.country)
    && !['eu', 'un', 'zz', 'xa', 'xb', 'qo'].includes(row.location.country) && countryNames.of(row.location.country.toUpperCase())
    && clean(row.location.city) && clean(row.location.fullLocation) && typeof row.location.remote === 'boolean'
    && typeof row.location.hybrid === 'boolean'), 'a native row has an unverified employer, ID, visibility or primary worksite')
  return page
}

function readDetail(body, row) {
  let detail
  try { detail = JSON.parse(body) } catch { requireCurrent(false, 'the selected role detail is not JSON') }
  const description = extractActiveDescription(detail?.jobAd?.sections?.jobDescription?.text)
  requireCurrent(detail?.id === row.id && detail.uuid === row.uuid && santen(detail.company) && detail.active === true
    && clean(detail.name) === clean(row.name) && publicJobUrl.exec(detail.postingUrl)?.[1] === row.id
    && isDeepStrictEqual(detail.location, row.location) && hasNativeIndiaLocation(detail.location.fullLocation)
    && detail.releasedDate === row.releasedDate && Number.isFinite(Date.parse(detail.releasedDate)) && description,
  'a selected role detail does not corroborate the active employer, worksite, vacancy and release date')
  return { id: row.id, postingUrl: detail.postingUrl, description, date: detail.releasedDate,
    qualifications: extractActiveDescription(detail.jobAd.sections.qualifications?.text) }
}

export async function runCurrentSanten({ signal: caller, sourceTimeoutMs = 90000, fetchImpl = globalThis.fetch, transport } = {}) {
  caller?.throwIfAborted()
  requireCurrent(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000,
    'the source deadline is invalid')
  const signal = AbortSignal.any([...(caller ? [caller] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const permitted = new Set([CAREERS, ASIA, ASIA_HANDOFF, ASIA_CANONICAL, BOARD])
  const receipts = [], expectedType = url => url.startsWith(API) ? 'application/json' : 'text/html'
  let lastStarted = 0
  const native = transport || createHTMLTransport({ validateURL: url => requireCurrent(permitted.has(url), 'unapproved native URL'),
    expectedContentType: expectedType }, { signal, fetchImpl: async (url, init) => {
    const wait = 500 - (Date.now() - lastStarted)
    if (wait > 0) await delay(wait, undefined, { signal: init.signal })
    lastStarted = Date.now()
    const response = await fetchImpl(url, { ...init, cache: 'no-store' })
    if (response.url === url && response.status === 301 && response.headers?.get('location') === redirects.get(url)
      && !isHttpAccessChallenge(response)) {
      await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
      return { status: 301, url, body: null, headers: new Headers({ location: redirects.get(url) }) }
    }
    try { await requireNativeHttpResponse(response, url, { context: 'Santen Careers', signal: init.signal, callerSignal: caller }) }
    catch (error) {
      receipts.push({ url, finalUrl: response.url, status: response.status, bodyComplete: false })
      throw error
    }
    return response
  } })

  async function read(url) {
    signal.throwIfAborted()
    requireCurrent(permitted.has(url), 'the requested URL was not declared by the source')
    const packet = await native(url, { signal, method: 'GET', redirect: 'manual', credentials: 'omit' })
    const receipt = { url, finalUrl: packet?.url, status: packet?.status, completedAt: packet?.completedAt, bodyComplete: false }
    receipts.push(receipt)
    requireCurrent(packet?.url === url && packet.bodyComplete === true && packet.headers
      && packet.body instanceof Uint8Array, 'invalid response identity or stream')
    if (redirects.has(url)) {
      requireCurrent(packet.status === 301 && packet.headers.location === redirects.get(url), 'the Asia Careers handoff changed',
        { httpStatus: packet.status, requestedUrl: url })
      Object.assign(receipt, { location: packet.headers.location, bodyComplete: true, bytes: 0 })
      return null
    }
    requireCurrent(packet.status === 200 && packet.headers['content-type']?.split(';')[0].trim().toLowerCase() === expectedType(url)
      && packet.body.length, 'the current public response type or body changed', { httpStatus: packet.status, requestedUrl: url })
    const body = new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
    requireCurrent(expectedType(url) !== 'text/html' || !activeHead(body).titles.some(title => challengeTitle.test(title)),
      'the public publisher returned an access challenge', { httpStatus: packet.status, requestedUrl: url,
        failureKind: 'blocked_or_access_denied', accessChallenge: true, upstreamOutage: true })
    Object.assign(receipt, { bodyComplete: true, bytes: packet.body.length, sha256: createHash('sha256').update(packet.body).digest('hex') })
    return body
  }

  async function listing(india = false) {
    const rows = []
    let total = null
    for (let offset = 0; total === null || offset < total; offset += pageSize) {
      const url = `${API}?limit=${pageSize}&${india ? 'country=in&' : ''}offset=${offset}`
      permitted.add(url)
      const page = readPage(await read(url), offset)
      requireCurrent(total === null || total === page.totalFound, 'the native total changed during pagination')
      total = page.totalFound
      rows.push(...page.content)
    }
    requireCurrent(new Set(rows.map(row => row.id)).size === total, 'the native roster repeats a posting ID')
    return rows.sort(byId)
  }

  async function snapshot() {
    checkCareers(await read(CAREERS))
    checkAsia(await read(ASIA))
    await read(ASIA_HANDOFF)
    await read(ASIA_CANONICAL)
    const cards = boardCards(await read(BOARD))
    const roster = await listing(), selected = await listing(true)
    const byPosting = new Map(roster.map(row => [row.id, row]))
    requireCurrent((cards.length > 0 || roster.length === 0) && cards.every(card => {
      const posting = byPosting.get(card.id)
      return posting && clean(posting.name) === card.title
        && hasNativeIndiaLocation(card.place) === (posting.location.country === 'in')
    }), 'the posted cards do not reconcile with the native account roster')
    const selectedSummary = rows => rows.map(row => ({ id: row.id, title: clean(row.name), uuid: row.uuid,
      location: row.location, date: row.releasedDate }))
    requireCurrent(isDeepStrictEqual(selectedSummary(selected), selectedSummary(roster.filter(row => row.location.country === 'in'))),
      'the native India country filter disagrees with the complete account roster')
    const candidates = selected.filter(row => !intake(row.name))
    requireCurrent(candidates.length <= 24, 'the selected role detail count exceeds the source check limit')
    const details = []
    for (const row of candidates) {
      permitted.add(row.ref)
      details.push(readDetail(await read(row.ref), row))
    }
    return { cards, roster, selected, candidates, details }
  }

  try {
    const opening = await snapshot(), closing = await snapshot()
    requireCurrent(isDeepStrictEqual(opening, closing), 'the public roster, India selection or role details changed during collection')
    const captureTimes = receipts.map(receipt => Date.parse(receipt.completedAt))
    const earliest = Math.min(...captureTimes), latest = Math.max(...captureTimes)
    const dated = captureTimes.every(Number.isFinite) && latest - earliest <= 120000 && latest <= Date.now()
    const declaredAt = dated ? new Date(latest).toISOString() : null
    const details = new Map(closing.details.map(detail => [detail.id, detail]))
    const jobs = closing.candidates.map(row => {
      const detail = details.get(row.id)
      return { source: SOURCE, company: COMPANY, title: row.name, jobId: row.id, requisitionId: row.refNumber || row.id,
        link: detail.postingUrl, sourceUrl: detail.postingUrl, applyUrl: detail.postingUrl, department: row.department?.label || null,
        country: 'India', city: row.location.city, location: row.location.fullLocation, postingDate: detail.date,
        jobDescription: detail.description, sourceDescription: detail.description, minimumQualification: detail.qualifications,
        nativeSourceRecord: row, sourceScopeComplete: false, sourceCompanyWideScopeComplete: false,
        sourceListingComplete: dated, lifecycleCleanupAllowed: false, scrapedAt: declaredAt }
    })
    const accounting = createRecruitmentObservationAccounting(SOURCE)
    for (const row of closing.roster) accounting.observe({ scope: 'smartrecruiters:Santen', id: row.id,
      title: row.name, nonVacancy: intake(row.name) })
    accounting.attach(jobs)
    const observation = jobs.nativeCollectionEvidence
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      ...observation, source: SOURCE, currentBoard: BOARD, regionUsesCorporateBoard: true, receipts,
      publicPostingCount: closing.roster.length, visibleCardCount: closing.cards.length,
      selectedPublicPostingCount: closing.selected.length, remoteFlagCount: closing.roster.filter(row => row.location.remote).length,
      outsidePrimaryIndiaCountryScope: 'remote work eligibility and company-wide recruitment',
      sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, { status: dated ? jobs.length ? 'complete-inventory' : 'verified-empty' : 'coverage-gap',
      surface: `${API}?limit=${pageSize}&country=in&offset=0`, firstParty: true, listingComplete: dated, pagesFetched: receipts.length,
      reportedTotal: dated ? jobs.length : null, indiaFacetCount: dated ? jobs.length : null, verifiedAt: declaredAt,
      reason: dated ? 'santen-public-native-primary-india-country-selection-reconciled' : 'native-capture-time-unavailable',
      lifecycleCleanupAllowed: false })
  } catch (error) {
    if (!caller?.aborted && error && Object.isExtensible(error)) error.nativeCollectionEvidence = { source: SOURCE, receipts,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false }
    throw error
  }
}
