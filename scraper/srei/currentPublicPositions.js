import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { DOMParser } from '@xmldom/xmldom'

import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

import { SREI_CATALOG } from './catalog.js'

const CAREERS = SREI_CATALOG.companyCareerPage
const PORTAL = SREI_CATALOG.jobListingsUrl
const PORTAL_SHA = 'a6d50bb24a0d0c6157ddd6a9de71c70db188cdaa99418c6f41989cfc6dbcb323'
const ON_LOAD = "javascript:xmlPost('./website','mode=create&customer_code=srei&viewname='+viewname+'&modulename='+modulename+'&pos_id='+null+'&bwi='+null, notesResponseHandler);"
const REQUEST_BODY = 'mode=create&customer_code=srei&viewname=Web&modulename=Recruitment&pos_id=null&bwi=null'
const XML_FIELDS = ['values', 'no_of_records', 'begin_index', 'end_index', 'viewName', 'OrderBy', 'Order', 'navigation', 'subject', 'headings', 'title']
const NAV_FIELDS = ['NoNext', 'NoPrevious', 'Page', 'No_Of_Page', 'order', 'current_orderby']
const SORT_KEY = 'position_main.POS_PUBLISH_DATE'
const ACCESS_STATUSES = new Set([401, 403, 406, 407, 423, 429, 451])
const ACCESS_LOCATION = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const SERVER_CLOCK_COLUMN = 11
const ROLE_CRITERIA = [
  { label: 24, content: 4, visible: 30 },
  { label: 20, content: 16, visible: 27 },
  { label: 5, content: 6, visible: 34 },
  { label: 22, content: 7, visible: 31 },
  { label: 25, content: 8, visible: 26 },
  { label: 21, content: 17, visible: 29 },
  { label: 23, content: 19, visible: 32 },
]

const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const fail = (message, fields = {}) => firstPartyFailure('srei', message, { failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields })
const need = (condition, message) => {
  if (!condition) throw fail(message)
}

function checkCareers(html) {
  const { titles } = activeHead(html)
  const document = readNativeDocument(html)
  const handoffs = document.nodes(node => node.tag === 'a' && /^Work with us$/i.test(document.text(node)))
  need(titles.length === 1 && /^Careers \| Srei \| Srei Infrastructure Financing Solutions$/i.test(titles[0])
    && !document.nodes(node => node.tag === 'base').length && handoffs.length === 1 && handoffs[0].attrs.href === PORTAL,
  'The verified first-party careers publisher or its EmployWise handoff changed')
}

function listingDeclaration(portal) {
  const document = readNativeDocument(portal.text)
  const bodies = document.nodes(node => node.tag === 'body')
  const { titles } = activeHead(portal.text)
  need(titles.length === 1 && titles[0] === 'Web View' && bodies.length === 1 && bodies[0].attrs.onload === ON_LOAD
    && !document.nodes(node => node.tag === 'base').length && portal.sha256 === PORTAL_SHA,
  'The reviewed public EmployWise positions client changed')
  return new URL('./website', PORTAL).href
}

function elements(node) {
  const values = []
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 1) {
      need(child.attributes.length === 0, 'Unexpected attribute in public positions XML')
      values.push(child)
    } else {
      need(child.nodeType === 3 && !child.nodeValue.trim(), 'Unexpected structural content in public positions XML')
    }
  }
  return values
}

function namedFields(node, names) {
  const fields = elements(node)
  need(fields.length === names.length && fields.every((field, index) => field.tagName === names[index]), 'Public positions field layout changed')
  return Object.fromEntries(fields.map(field => [field.tagName, field]))
}

function scalar(node) {
  need(Array.from(node.childNodes).every(child => child.nodeType === 3 || child.nodeType === 4), 'Unexpected nested content in public position field')
  return node.textContent
}

function count(node) {
  const value = scalar(node)
  need(/^(?:0|[1-9]\d{0,5})$/.test(value), 'Public positions count is malformed')
  return Number(value)
}

function parseListing(xml) {
  need(xml.length <= 1000000 && !/<!\s*(?:DOCTYPE|ENTITY)/i.test(xml), 'Unexpected public positions XML declaration or length')
  const reportError = () => { throw fail('Malformed public positions XML') }
  const document = new DOMParser({ errorHandler: { warning: reportError, error: reportError, fatalError: reportError } }).parseFromString(xml, 'text/xml')
  const root = document.documentElement
  need(root?.tagName === 'root' && root.attributes.length === 0, 'Public positions XML publisher layout changed')
  const fields = namedFields(root, XML_FIELDS)
  const navigation = namedFields(fields.navigation, NAV_FIELDS)
  const rows = elements(fields.values)
  const total = count(fields.no_of_records)
  const begin = count(fields.begin_index)
  const end = count(fields.end_index)
  const pageCount = count(navigation.No_Of_Page)
  need(total > 0 && begin === 1 && end === Math.min(total, 5) && rows.length === end && pageCount === Math.ceil(total / 5)
    && scalar(fields.viewName) === 'Web' && scalar(fields.OrderBy) === SORT_KEY && scalar(fields.Order) === 'desc'
    && ['subject', 'headings', 'title'].every(name => scalar(fields[name]) === 'null')
    && scalar(navigation.NoPrevious) === 'true' && scalar(navigation.NoNext) === String(pageCount === 1)
    && count(navigation.Page) === 0 && scalar(navigation.order) === 'desc' && scalar(navigation.current_orderby) === SORT_KEY,
  'The public first-page positions or pagination evidence changed')

  const nativeRows = rows.map((row, index) => {
    need(row.tagName === 'row' + (index + 2), 'The public native position row order changed')
    const cells = elements(row)
    need(cells.length === 36 && cells.every(cell => cell.tagName === 'displayvalue'), 'The public position column layout changed')
    const values = cells.map(scalar)
    need(/^\d{1,12}$/.test(values[10]) && values[2].trim() && values[3].trim()
      && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d+$/.test(values[0]) && /^\d{4}-\d\d-\d\d$/.test(values[1])
      && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{6}$/.test(values[SERVER_CLOCK_COLUMN]),
    'The public position identity, worksite, or authored date layout changed')
    return values
  })
  need(new Set(nativeRows.map(row => row[10])).size === nativeRows.length
    && new Set(nativeRows.map(row => row[SERVER_CLOCK_COLUMN])).size === 1, 'Public position identities or render clocks are inconsistent')
  return { total, begin, end, pageCount, nativeRows, renderClock: nativeRows[0][SERVER_CLOCK_COLUMN] }
}

function describePosition(row) {
  const criteria = ROLE_CRITERIA.flatMap(({ label, content, visible }) => {
    if (row[visible] !== 'Y' || !row[label].trim() || row[label] === 'null' || !row[content].trim() || row[content] === 'null') return []
    const text = extractActiveDescription(row[content])
    return text ? [{ label: row[label], text }] : []
  })
  return {
    nativeId: row[10], title: row[2], authoredWorksite: row[3], nativeCountry: null,
    postedAtRaw: row[0], closesOnRaw: row[1], criteria,
    applicationControlDeclared: row[14] === 'Y', applicationUrl: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

function comparable({ total, begin, end, pageCount, nativeRows }) {
  return JSON.stringify({ total, begin, end, pageCount, rows: nativeRows.map(row => row.filter((_, index) => index !== SERVER_CLOCK_COLUMN)) })
}

export async function readCurrentSrei(options = {}) {
  const { fetchImpl = fetch, signal: caller, now } = options
  caller?.throwIfAborted()
  const timeout = options.sourceTimeoutMs ?? 90000
  const interval = options.requestIntervalMs ?? 500
  need(Number.isSafeInteger(timeout) && timeout > 0 && timeout <= 120000 && Number.isSafeInteger(interval)
    && interval >= (options.fetchImpl ? 0 : 500) && interval <= 5000, 'Invalid public positions request bounds')
  const signal = AbortSignal.any([AbortSignal.timeout(timeout), ...(caller ? [caller] : [])])
  const receipts = []
  let nextRead = 0

  const read = async (url, request, mime) => {
    signal.throwIfAborted()
    if (performance.now() < nextRead) await delay(nextRead - performance.now(), undefined, { signal })
    nextRead = performance.now() + interval
    const packet = await boundedDeclaredPublicRead(url, { request, signal, overflowError: fail('Public positions response exceeded its byte bound'),
      fetchImpl: async (requested, init) => {
        const response = await fetchImpl(requested, { ...init, credentials: 'omit', cache: 'no-store',
          headers: { ...init.headers, Accept: request.method === 'POST' ? 'application/xml,text/xml' : 'text/html',
            ...(request.method === 'POST' ? { Referer: PORTAL } : {}) } })
        if (ACCESS_STATUSES.has(response.status) || isHttpAccessChallenge(response) || response.headers.get('x-vercel-mitigated') === 'challenge'
          || ACCESS_LOCATION.test(response.headers.get('location') ?? '')) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw fail('Public positions access is restricted', { requestedUrl: url, status: response.status, failureKind: 'blocked_or_access_denied', upstreamOutage: true })
        }
        if (response.status !== 200 || response.url !== url || !mime.test(response.headers.get('content-type') ?? '')) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw fail('The exact public positions HTTP response or MIME changed', { requestedUrl: url, status: response.status })
        }
        return response
      },
    })
    signal.throwIfAborted()
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    const sha256 = digest(bytes)
    receipts.push({ url, status: packet.status, method: request.method, bytes: bytes.length, sha256 })
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), sha256 }
  }

  const pass = async () => {
    const careers = await read(CAREERS, { method: 'GET' }, /^text\/html(?:;|$)/i)
    checkCareers(careers.text)
    const portal = await read(PORTAL, { method: 'GET' }, /^text\/html(?:;|$)/i)
    const result = await read(listingDeclaration(portal), { method: 'POST', body: REQUEST_BODY }, /^(?:text|application)\/xml(?:;|$)/i)
    return { publisherHash: careers.sha256, portalHash: portal.sha256, listing: parseListing(result.text) }
  }

  try {
    const opening = await pass()
    const closing = await pass()
    need(opening.publisherHash === closing.publisherHash && opening.portalHash === closing.portalHash
      && comparable(opening.listing) === comparable(closing.listing), 'The closing public first-page positions changed')
    const positions = opening.listing.nativeRows.map(describePosition)
    const observedAt = typeof now === 'function' ? now() : now
    caller?.throwIfAborted()
    signal.throwIfAborted()
    const jobs = attachInventoryEvidence([], {
      status: 'coverage-gap', surface: PORTAL, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
      pagesFetched: receipts.length, reportedTotal: null, indiaFacetCount: null, verifiedAt: observedAt ?? new Date().toISOString(),
      reason: 'The SREI first page publishes native role profiles. Remaining inventory and role-specific application URLs are unverified.',
    })
    const observation = { source: 'srei', recordKind: 'vacancy-rows', observedRecordCount: positions.length,
      observedVacancyCount: positions.length, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null }
    attachSourceObservationEvidence(jobs, observation)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      ...observation, providerReportedPositions: opening.listing.total, providerReportedPages: opening.listing.pageCount,
      positions, nativeOpeningFields: opening.listing.nativeRows, openingClosingMatched: true,
      openingRenderClock: opening.listing.renderClock, closingRenderClock: closing.listing.renderClock,
      publicRequestReceipts: receipts, lifecycleCleanupAllowed: false,
    } })
    return jobs
  } catch (error) {
    caller?.throwIfAborted()
    throw error
  }
}
