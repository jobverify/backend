import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { readParadoxPreload } from '../../scraper-support/shared/paradoxPublicInventory.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const careers = 'https://careers.nordstrom.com/'
const listing = new URL('/jobs', careers).href

const requireCurrent = (condition, message) => {
  if (!condition) throw Object.assign(Error(`Nordstrom public roster: ${message}`), {
    softFailure: true, failureKind: 'parser_or_contract_error', abortRetries: true,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

function searchPage(html, url, number) {
  const titles = activeHead(html).titles
  requireCurrent(titles.length === 1 && titles[0] === 'Search Jobs at Nordstrom', 'listing identity changed')
  const document = readNativeDocument(html)
  requireCurrent(!document.nodes((node) => node.tag === 'base').length, 'listing base URL changed')
  const search = readParadoxPreload(html)?.jobSearch
  requireCurrent(Array.isArray(search?.jobs) && Number.isSafeInteger(search.totalJob) && search.totalJob >= 0
    && search.isLoading === false && Number(search.params?.page_number || 1) === number, 'search state changed')
  const next = document.nodes((node) => node.tag === 'a' && node.attrs['data-testid'] === 'jobs-pagination_link_next'
    && node.attrs['aria-disabled'] !== 'true').map((node) => node.attrs.href).filter(Boolean)
  requireCurrent(next.length <= 1, 'multiple active next pages')
  let nextUrl = null
  if (next.length) {
    const target = new URL(next[0], url)
    requireCurrent(target.href === new URL(`/jobs/page/${number + 1}`, careers).href, 'next page changed')
    nextUrl = target.href
  }
  const records = search.jobs.map(({ uniqueID: id, reference, title, companyName, originalURL, locations }) => ({
    id, reference, title, companyName, originalURL, locations: Array.isArray(locations)
      ? locations.map((location) => ({ country: location?.country, countryAbbr: location?.countryAbbr,
        city: location?.city, state: location?.state })) : [],
  }))
  requireCurrent(records.every(({ id, title }) => typeof id === 'string' && id.trim() && typeof title === 'string' && title.trim()),
    'current job identity is missing')
  const identity = createHash('sha256').update(JSON.stringify({ total: search.totalJob, params: search.params, records, nextUrl })).digest('hex')
  return { url, number, total: search.totalJob, records, nextUrl, identity }
}

function jobGeography(records) {
  const counts = { foreign: 0, india: 0, unknown: 0 }
  for (const record of records) {
    const locations = record.locations.map(({ country, countryAbbr }) => ({ name: nativeCountryName(country), code: nativeCountryName(countryAbbr) }))
    if (!locations.length || locations.some(({ name, code }) => !name || name !== code)) counts.unknown += 1
    else if (locations.some(({ name }) => name === 'India')) counts.india += 1
    else counts.foreign += 1
  }
  return counts
}

export async function runNordstromPublicInventory({ signal: callerSignal, fetchImpl = fetch, maxPages = 100,
  requestIntervalMs = 350, sourceTimeoutMs = 240000 } = {}) {
  requireCurrent(Number.isSafeInteger(maxPages) && maxPages > 0 && maxPages <= 100
    && Number.isSafeInteger(requestIntervalMs) && requestIntervalMs >= 0
    && Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 300000, 'invalid collection bounds')
  const timeout = AbortSignal.timeout(sourceTimeoutMs)
  const signal = callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout
  const receipts = []
  const read = async (url) => {
    signal.throwIfAborted()
    if (receipts.length && requestIntervalMs) await delay(requestIntervalMs, undefined, { signal })
    const original = await boundedDeclaredPublicGet(url, {
      signal, timeoutMs: Math.min(15000, sourceTimeoutMs), overflowError: Error('Nordstrom public roster exceeded the byte limit'),
      fetchImpl: async (requested, init) => {
        const response = await fetchImpl(requested, { ...init, credentials: 'omit', cache: 'no-store' })
        try {
          await requireNativeHttpResponse(response, requested, { context: 'Nordstrom public roster', signal: init.signal, callerSignal })
        } catch (error) {
          if (error.status === 202) error.abortRetries = true
          throw error
        }
        return response
      },
    })
    requireCurrent(/^text\/html\b/i.test(original.headers['content-type'] ?? ''), 'expected HTML from the public source')
    const bytes = Buffer.from(original.bodyBase64, 'base64')
    requireCurrent(bytes.length <= 4 * 1024 * 1024, 'listing document exceeded the byte limit')
    receipts.push({ url, status: original.status, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    return bytes.toString('utf8')
  }

  const publisher = await read(careers)
  const title = activeHead(publisher).titles
  const document = readNativeDocument(publisher)
  requireCurrent(title.length === 1 && title[0] === 'Careers at Nordstrom' && !document.nodes((node) => node.tag === 'base').length
    && document.nodes((node) => node.tag === 'a' && document.text(node) === 'Explore Careers'
      && ['https://careers.nordstrom.com/jobs', '/jobs'].includes(node.attrs.href)).length > 0, 'first-party jobs declaration changed')

  const records = []
  const opening = []
  const ids = new Set()
  let nextUrl = listing
  let reportedTotal = null
  let hold = null
  for (let number = 1; nextUrl && number <= maxPages; number += 1) {
    const page = searchPage(await read(nextUrl), nextUrl, number)
    reportedTotal ??= page.total
    if (page.total !== reportedTotal || records.length + page.records.length > reportedTotal
      || page.records.some(({ id }) => ids.has(id)) || new Set(page.records.map(({ id }) => id)).size !== page.records.length) {
      hold = 'current-native-pagination-drift'
      break
    }
    opening.push(page)
    records.push(...page.records)
    for (const { id } of page.records) ids.add(id)
    nextUrl = page.nextUrl
  }
  if (!hold && (nextUrl || records.length !== reportedTotal)) hold = 'current-native-pagination-incomplete'
  if (!hold) {
    for (const page of opening) {
      const closing = searchPage(await read(page.url), page.url, page.number)
      if (closing.identity !== page.identity) {
        hold = 'current-native-closing-context-changed'
        break
      }
    }
  }
  signal.throwIfAborted()

  const countries = jobGeography(records)
  const selectedComplete = hold === null
  const verifiedEmpty = selectedComplete && countries.india === 0 && countries.unknown === 0
  const jobs = []
  attachSourceObservationEvidence(jobs, { source: 'nordstrom', recordKind: 'vacancy-rows',
    observedRecordCount: records.length, observedVacancyCount: records.length, sourceScopeComplete: false,
    companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: 'nordstrom', publisher: careers, surface: listing, reportedConfiguredBoardTotal: reportedTotal,
    observedNativeRecords: records.length, countries, selectedPaginationComplete: selectedComplete, hold,
    verifiedConfiguredBoardIndiaJobCount: verifiedEmpty ? 0 : null, companyGlobalTotal: null, companyIndiaTotal: null,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, originalResponses: receipts,
  } })
  return attachInventoryEvidence(jobs, { status: verifiedEmpty ? 'verified-empty' : 'coverage-gap', surface: listing, firstParty: true,
    listingComplete: verifiedEmpty, lifecycleCleanupAllowed: false, pagesFetched: receipts.length - 1,
    verifiedAt: new Date().toISOString(), reason: verifiedEmpty
      ? 'Paired complete Nordstrom public roster and typed worksites establish zero India roles on the configured board'
      : hold ?? 'Current Nordstrom observation includes roles with unresolved or India worksites',
  })
}
