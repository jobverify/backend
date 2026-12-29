import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { hasNativeIndiaLocation } from '../../scraper-support/utils/greenhouseLocations.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE = 'rolandberger'
const COMPANY = 'Roland Berger'
const LEGACY = 'https://www.rolandberger.com/en/Join/All-Jobs/'
const CAREERS = 'https://www.rolandberger.com/en/join/all-jobs'
const TENANT = 'RolandBerger'
const API = `https://api.smartrecruiters.com/v1/companies/${TENANT}/postings`
const POSTING = /^https:\/\/jobs\.smartrecruiters\.com\/RolandBerger\/([1-9]\d{14})(?:-[^/?#]+)?(?:\?oga=true)?$/
const ID = /^[1-9]\d{14}$/
const PAGE_SIZE = 100
const names = new Intl.DisplayNames(['en'], { type: 'region' })
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const byID = (left, right) => left.id.localeCompare(right.id)
const requireCurrent = (condition, message, details) => {
  if (!condition) throw Object.assign(new Error(`Roland Berger current Jobs: ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false, ...details,
  })
}
const scope = row => ({ id: row.id, title: clean(row.name), country: row.location.country, city: clean(row.location.city),
  remote: row.location.remote, hybrid: row.location.hybrid, public: row.visibility === 'PUBLIC' })
const namedCountry = code => typeof code === 'string' && /^[a-z]{2}$/.test(code) && !['eu', 'un', 'zz', 'xa', 'xb', 'qo'].includes(code)
  && names.of(code.toUpperCase()) !== code.toUpperCase()
const needsRoleScope = row => row.location.remote
  || clean(row.location.hybridDescription) && !/^(?:Minimum \d+ days per week on office\/client site|\d+ jours en télétravail maximum \/ semaine)$/i
    .test(clean(row.location.hybridDescription))
  || /^(?:DACH|EMEA|APAC|AMER|LATAM|Worldwide|Global|Anywhere|Europe|Asia|Africa|North America|South America|Middle East)\b/i.test(row.location.city)

function publisher(html) {
  const original = readNativeDocument(html), doc = readVisibleNativeDocument(html, { strict: true })
  const canonicals = original.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const selectors = doc.nodes(node => node.tag === 'select' && node.attrs['data-job-search-facet'] === 'country')
  requireCurrent(isDeepStrictEqual(activeHead(html).titles, ['All Jobs | Roland Berger']) && isDeepStrictEqual(canonicals, [CAREERS])
    && !original.nodes(node => node.tag === 'base').length && selectors.length === 1
    && doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'Jobs').length === 1,
  'the current employer Careers page or country facet changed')
  const options = original.nodes(node => node.tag === 'option', selectors[0])
  const countries = new Set(options.map(node => node.attrs.value))
  requireCurrent(options.some(node => node.attrs.value === 'india' && doc.text(node) === 'India')
    && options.some(node => node.attrs.value === '' && doc.text(node) === 'All')
    && options.every(node => !node.attrs.value || !Object.hasOwn(node.attrs, 'selected')),
  'the employer page does not show its all-country listing')
  const lists = doc.nodes(node => node.tag === 'ul' && Object.hasOwn(node.attrs, 'data-join-filterable'))
  const cards = lists.flatMap(list => original.nodes(node => node.tag === 'li' && Object.hasOwn(node.attrs, 'data-country'), list))
  requireCurrent(lists.length && cards.length === doc.nodes(node => node.tag === 'li' && Object.hasOwn(node.attrs, 'data-country')).length,
    'visible posting cards are outside the authored listing')
  return cards.map(card => {
    const titles = original.nodes(node => node.tag === 'h1', card).map(doc.text)
    const links = original.nodes(node => node.tag === 'a' && doc.text(node) === 'Apply Now', card)
    const id = POSTING.exec(links[0]?.attrs.href ?? '')?.[1]
    const places = clean(card.attrs['data-country']).split(' ')
    requireCurrent(titles.length === 1 && clean(titles[0]) && links.length === 1 && id && places.every(place => place && countries.has(place)),
      'a visible job card has an incomplete tenant, title or country selection')
    return { id, title: clean(titles[0]), countries: places, category: card.attrs['data-level'] }
  })
}

function readPage(body, offset) {
  let page
  try { page = JSON.parse(body) } catch { requireCurrent(false, 'the public posting response is not valid JSON') }
  requireCurrent(page?.offset === offset && page.limit === PAGE_SIZE && Number.isSafeInteger(page.totalFound)
    && page.totalFound >= 0 && page.totalFound <= 1200 && Array.isArray(page.content)
    && page.content.length === Math.min(PAGE_SIZE, Math.max(0, page.totalFound - offset)),
  'the native page total, offset or records are incomplete')
  requireCurrent(page.content.every(row => ID.test(row?.id ?? '') && row.company?.identifier === TENANT && row.company?.name === COMPANY
    && row.ref === `${API}/${row.id}` && clean(row.name) && row.visibility === 'PUBLIC' && typeof row.location?.remote === 'boolean'
    && namedCountry(row.location.country) && clean(row.location.city) && clean(row.location.fullLocation)
    && Object.keys(row.location).every(key => ['address', 'city', 'region', 'country', 'remote', 'hybrid', 'hybridDescription',
      'latitude', 'longitude', 'fullLocation', 'postalCode'].includes(key))
    && ['address', 'postalCode', 'hybridDescription'].every(key => row.location[key] == null || typeof row.location[key] === 'string')),
  'a native posting has an unverified employer or location')
  return page
}

function postingDetail(body, row) {
  let detail
  try { detail = JSON.parse(body) } catch { requireCurrent(false, 'a current role detail is not valid JSON') }
  requireCurrent(detail?.id === row.id && detail.company?.identifier === TENANT && detail.company?.name === COMPANY
    && POSTING.exec(detail.postingUrl ?? '')?.[1] === row.id && clean(detail.name) === clean(row.name)
    && isDeepStrictEqual(detail.location, row.location),
  'a current role detail disagrees with its native identity or listing worksite')
  const sections = detail.jobAd?.sections
  const description = extractActiveDescription(sections?.jobDescription?.text)
  const qualifications = extractActiveDescription(sections?.qualifications?.text)
  const context = [description, qualifications].filter(Boolean).join(' ')
  const parisRole = row.location.remote && row.location.country === 'fr' && row.location.city === 'Paris'
    && /\bAu (?:bureau de Paris|sein du service Research de Paris)\b/i.test(context)
  const germanRegion = !row.location.remote && row.location.country === 'de' && row.location.city === 'DACH'
    && /\bGermany$/.test(row.location.fullLocation) && description
  return { id: row.id, location: detail.location, postingUrl: detail.postingUrl, description, qualifications,
    countryQualified: !needsRoleScope(row) || parisRole || Boolean(germanRegion), date: detail.releasedDate }
}

export async function runCurrentRolandBerger({ signal: caller, sourceTimeoutMs = 90000, fetchImpl = globalThis.fetch } = {}) {
  caller?.throwIfAborted()
  requireCurrent(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'invalid source deadline')
  const signal = AbortSignal.any([...(caller ? [caller] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const permitted = new Set([LEGACY]), receipts = []
  const transport = createHTMLTransport({ validateURL: url => requireCurrent(permitted.has(url), 'read outside the current declared publisher'),
    expectedContentType: url => url.startsWith(API) ? 'application/json' : 'text/html' }, {
    signal, fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, { ...init, cache: 'no-store' })
      receipts.push({ url, status: response.status, finalUrl: response.url, location: response.headers.get('location'),
        retryAfter: response.headers.get('retry-after'), bodyComplete: false })
      if (url === LEGACY && response.url === url && response.status === 308 && !isHttpAccessChallenge(response)) {
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        const headers = new Headers(response.headers)
        headers.delete('content-length')
        return { status: response.status, url: response.url, headers, body: null }
      }
      await requireNativeHttpResponse(response, url, { context: 'Roland Berger current Jobs', signal: init.signal, callerSignal: caller ?? null })
      return response
    },
  })
  let lastStarted = 0
  async function read(url) {
    const wait = 500 - (Date.now() - lastStarted)
    if (wait > 0) await delay(wait, undefined, { signal })
    lastStarted = Date.now()
    const packet = await transport(url)
    if (packet.status === 308) return packet
    const expected = url.startsWith(API) ? 'application/json' : 'text/html'
    requireCurrent(packet.body.length && packet.headers['content-type']?.split(';')[0].trim().toLowerCase() === expected,
      'a public response format changed')
    const body = new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
    if (expected === 'text/html') requireCurrent(!activeHead(body).titles.some(title =>
      /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title)),
    'the public source returned an access challenge', { httpStatus: packet.status, requestUrl: url, accessChallenge: true,
      failureKind: 'blocked_or_access_denied' })
    Object.assign(receipts.at(-1), { bodyComplete: true, bytes: packet.body.length, sha256: createHash('sha256').update(packet.body).digest('hex') })
    return { ...packet, body }
  }
  async function listing({ india = false } = {}) {
    const records = []
    let total = null
    for (let offset = 0; total === null || offset < total; offset += PAGE_SIZE) {
      const url = `${API}?limit=${PAGE_SIZE}&${india ? 'country=in&' : ''}offset=${offset}`
      permitted.add(url)
      const page = readPage((await read(url)).body, offset)
      requireCurrent(total === null || total === page.totalFound, 'the current native total changed during pagination')
      total = page.totalFound
      records.push(...page.content)
    }
    requireCurrent(new Set(records.map(row => row.id)).size === total, 'the paginated native roster repeats a posting identity')
    return records.toSorted(byID)
  }
  async function snapshot() {
    const handoff = await read(LEGACY)
    requireCurrent(handoff.status === 308 && handoff.headers.location === CAREERS, 'the exact legacy publisher redirect changed',
      { httpStatus: handoff.status, requestUrl: LEGACY })
    permitted.add(CAREERS)
    const cards = publisher((await read(CAREERS)).body), native = await listing(), india = await listing({ india: true })
    const byId = new Map(native.map(row => [row.id, row]))
    requireCurrent(cards.length && cards.every(card => {
      const row = byId.get(card.id)
      return row && clean(row.name) === card.title && card.countries.includes('india') === (row.location.country === 'in')
    }), 'the first-party cards do not reconcile with the exact native posting IDs and India scope')
    requireCurrent(isDeepStrictEqual(native.filter(row => row.location.country === 'in').map(scope), india.map(scope)),
      'the native India facet disagrees with the complete native roster')
    const candidates = native.filter(row => needsRoleScope(row) || row.location.country === 'in')
    requireCurrent(candidates.length <= 24, 'the public role detail scope exceeds its verification limit')
    const details = []
    for (const row of candidates) {
      permitted.add(row.ref)
      details.push(postingDetail((await read(row.ref)).body, row))
    }
    return { cards, native, india, details }
  }

  try {
    const opening = await snapshot(), closing = await snapshot()
    requireCurrent(isDeepStrictEqual(opening, closing), 'the current publisher, native page or role scope changed during verification')
    const detailsById = new Map(closing.details.map(detail => [detail.id, detail]))
    const jobs = closing.india.flatMap(row => {
      const detail = detailsById.get(row.id)
      if (!detail?.description || !hasNativeIndiaLocation(row.location.fullLocation)) return []
      return [{ source: SOURCE, company: COMPANY, title: row.name, jobId: row.id, requisitionId: row.refNumber || row.id,
        link: detail.postingUrl, sourceUrl: detail.postingUrl, applyUrl: detail.postingUrl, department: row.department?.label || null,
        country: 'India', city: row.location.city, location: row.location.fullLocation, postingDate: row.releasedDate || null,
        jobDescription: detail.description, sourceDescription: detail.description, minimumQualification: detail.qualifications,
        nativeSourceRecord: structuredClone(row), sourceScopeComplete: false, sourceCompanyWideScopeComplete: false,
        lifecycleCleanupAllowed: false, scrapedAt: new Date().toISOString() }]
    })
    const complete = closing.details.every(detail => detail.countryQualified) && closing.india.length === jobs.length
    for (const job of jobs) job.sourceListingComplete = complete
    const count = closing.native.length
    const evidence = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: count, observedVacancyCount: count,
      sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
      nativeRecords: closing.native, nativeIndiaFacetCount: closing.india.length, publisherCardCount: closing.cards.length,
      distinctPublisherPostings: new Set(closing.cards.map(card => card.id)).size, roleProofs: closing.details, receipts }
    attachSourceObservationEvidence(jobs, evidence)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: evidence, configurable: true })
    return attachInventoryEvidence(jobs, { status: complete ? 'complete-inventory' : 'coverage-gap', surface: API,
      firstParty: true, listingComplete: complete, pagesFetched: receipts.length, reportedTotal: count,
      indiaFacetCount: complete ? jobs.length : null, lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
      reason: complete ? 'current-roland-berger-smartrecruiters-roster-and-india-facet-reconciled' : 'current-native-regional-or-role-scope-unverified' })
  } catch (error) {
    if (!caller?.aborted && error && typeof error === 'object' && Object.isExtensible(error)) error.nativeCollectionEvidence = { source: SOURCE, receipts }
    throw error
  }
}
