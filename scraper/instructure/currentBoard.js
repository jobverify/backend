import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { verifyUnavailableAshbyRoles } from '../../scraper-support/utils/ashbyScopeEvidence.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'

const CAREERS = 'https://www.instructure.com/about/careers'
const BOARD = 'https://jobs.ashbyhq.com/instructure'
const FEED = 'https://api.ashbyhq.com/posting-api/job-board/instructure'
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const byID = (left, right) => left.id.localeCompare(right.id)
const failure = (message, details = {}) => Object.assign(new Error(`Instructure current board: ${message}`), {
  softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false, ...details,
})
const requireBoard = (condition, message) => { if (!condition) throw failure(message) }

function publisherCards(html) {
  const original = readNativeDocument(html)
  const visible = readVisibleNativeDocument(html, { strict: true })
  const canonicals = original.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  requireBoard(isDeepStrictEqual(activeHead(html).titles, ['Instructure Careers: Build the Future of Learning'])
    && isDeepStrictEqual(canonicals, [CAREERS]) && !original.nodes(node => node.tag === 'base').length
    && visible.nodes(node => node.tag === 'a' && node.attrs.href === '#open-positions').length > 0,
  'current employer and active Open Positions section changed')
  const cards = visible.nodes(node => visible.hasClass(node, 'ashby-careers-block__item')).map(node => {
    const links = node.children.filter(child => child.tag === 'h4' && visible.hasClass(child, 'ashby-careers-block__item-title'))
      .flatMap(heading => heading.children.filter(child => child.tag === 'a' && !child.inert))
    const link = links[0], url = link?.attrs.href, id = url?.slice(BOARD.length + 1)
    requireBoard(links.length === 1 && UUID.test(id ?? '') && url === `${BOARD}/${id}` && visible.text(link)
      && clean(node.attrs['data-location']), 'an active employer card has incomplete Ashby identity')
    return { id, title: visible.text(link), location: clean(node.attrs['data-location']) }
  }).sort(byID)
  requireBoard(cards.length && new Set(cards.map(card => card.id)).size === cards.length, 'current employer roster is empty or contains duplicate role identities')
  return cards
}

function nativeFeed(html) {
  const feed = JSON.parse(html), jobs = feed?.jobs
  requireBoard(!publicAtsInventoryError(feed) && feed?.apiVersion === '1' && Array.isArray(jobs)
    && [feed.next, feed.nextPage, feed.nextCursor].every(value => value == null) && feed.hasMore !== true,
  'native roster envelope is incomplete')
  requireBoard(jobs.every(row => UUID.test(row?.id ?? '') && typeof row.isListed === 'boolean'
    && (!row.isListed || row.jobUrl === `${BOARD}/${row.id}` && row.applyUrl === `${row.jobUrl}/application`))
    && new Set(jobs.map(row => row.id)).size === jobs.length, 'native roster identity changed')
  return { ...feed, jobs: jobs.toSorted(byID) }
}

export async function runInstructureBoard(provider, { signal: caller, sourceTimeoutMs = 90000, fetchImpl = globalThis.fetch } = {}) {
  caller?.throwIfAborted()
  requireBoard(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'invalid source deadline')
  const stop = new AbortController()
  const signal = AbortSignal.any([...(caller ? [caller] : []), stop.signal, AbortSignal.timeout(sourceTimeoutMs)])
  const receipts = [], permitted = new Set([CAREERS]), missingRoles = new Set()
  const transport = createHTMLTransport({ expectedContentType: url => url === FEED ? 'application/json' : 'text/html',
    validateURL: url => requireBoard(permitted.has(url), 'read is outside the declared public board') }, { signal,
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, init)
      if (missingRoles.has(url) && response.url === url && response.status === 404 && !isHttpAccessChallenge(response)) return response
      try { await requireNativeHttpResponse(response, url, { context: 'Instructure current publisher', signal: init.signal, callerSignal: caller ?? null }) }
      catch (error) { if (error.failureKind === 'blocked_or_access_denied') stop.abort(error); throw error }
      return response
    },
  })
  let lastStart = 0
  async function read(url) {
    const wait = 500 - (Date.now() - lastStart)
    if (wait > 0) await delay(wait, undefined, { signal })
    lastStart = Date.now()
    const packet = await transport(url), type = packet.headers['content-type']?.split(';')[0].trim().toLowerCase()
    requireBoard(packet.body.length && type === (url === FEED ? 'application/json' : 'text/html'), 'unexpected public response format')
    const html = new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
    if (type === 'text/html' && activeHead(html).titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
      const error = failure('public publisher access challenge', { httpStatus: packet.status, accessChallenge: true, failureKind: 'blocked_or_access_denied' })
      stop.abort(error)
      throw error
    }
    receipts.push({ url, status: packet.status, bytes: packet.body.length, sha256: createHash('sha256').update(packet.body).digest('hex') })
    return { url, status: packet.status, html }
  }
  async function snapshot() {
    const cards = publisherCards((await read(CAREERS)).html)
    permitted.add(FEED)
    const feed = nativeFeed((await read(FEED)).html)
    const active = feed.jobs.filter(row => row.isListed), listed = new Map(active.map(row => [row.id, row]))
    const roles = new Map(cards.map(card => [card.id, card]))
    const absent = cards.filter(card => !listed.has(card.id)).map(card => card.id)
    const absentUrls = absent.map(id => `${BOARD}/${id}`)
    for (const url of absentUrls) { permitted.add(url); missingRoles.add(url) }
    const unavailable = await verifyUnavailableAshbyRoles(absent, { boardToken: 'instructure' }, { fetchPage: read, signal })
    for (const url of absentUrls) { permitted.delete(url); missingRoles.delete(url) }
    const activeCardsMatch = active.every(row => roles.get(row.id)?.title === clean(row.title)
      && roles.get(row.id)?.location === clean(row.location))
    return { cards, feed, active, unavailable, configuredScopeComplete: activeCardsMatch && unavailable.proofs.length === absent.length }
  }

  const opening = await snapshot(), closing = await snapshot()
  requireBoard(isDeepStrictEqual(opening.cards, closing.cards) && isDeepStrictEqual(opening.feed, closing.feed),
    'publisher or native roster changed during verification')
  const configuredScopeComplete = opening.configuredScopeComplete && closing.configuredScopeComplete
  const jobs = await createPublishingGapAtsScraper({ ...provider, atsPlatform: 'ashby', boardToken: 'instructure',
    sourceScopeComplete: configuredScopeComplete }).run({ signal, fetchJson: async url => {
    requireBoard(url === FEED, 'mapping requested an undeclared native board')
    return closing.feed
  } })
  for (const job of jobs) Object.assign(job, { sourceScopeComplete: false, sourceCompanyWideScopeComplete: false, lifecycleCleanupAllowed: false })
  const evidence = readInventoryEvidence(jobs)
  const observations = { source: provider.source, recordKind: 'vacancy-rows', observedRecordCount: closing.active.length,
    observedVacancyCount: closing.active.length, companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false,
    lifecycleCleanupAllowed: false, receipts, publisherCards: closing.cards, openingUnavailable: opening.unavailable,
    closingUnavailable: closing.unavailable, configuredBoardTotal: closing.active.length }
  attachSourceObservationEvidence(jobs, observations)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: observations })
  return attachInventoryEvidence(jobs, { ...evidence, pagesFetched: receipts.length, lifecycleCleanupAllowed: false,
    indiaFacetCount: evidence.listingComplete ? evidence.indiaFacetCount : null,
    reason: evidence.listingComplete ? 'current-instructure-ashby-roster-and-native-unavailability-reconciled' : evidence.reason })
}
