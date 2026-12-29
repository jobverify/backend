import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { greenhouseLocationLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'

export const CAREERS_URL = 'https://censys.com/careers/'
export const FEED_URL = 'https://boards-api.greenhouse.io/v1/boards/censys/jobs?content=true'
const ROLE_PATH = /^https:\/\/job-boards\.greenhouse\.io\/censys\/jobs\/(\d+)$/
const text = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
const US = 'United States'

function requireCensys(condition, message) {
  if (!condition) throw Object.assign(new Error(`[censys] ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function publisherDocument(html, url) {
  const head = activeHead(html)
  if (head.titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
    throw Object.assign(new Error(`[censys] HTTP 200 access challenge at ${url}`), {
      httpStatus: 200, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const publicRoleCanonical = ROLE_PATH.test(url) && canonicals[0] === url.replace(/^https:/, 'http:')
  requireCensys(canonicals.length === 1 && (canonicals[0] === url || publicRoleCanonical)
    && !document.nodes(node => node.tag === 'base' || node.attrs['http-equiv']?.toLowerCase() === 'refresh').length,
  'Current Censys publisher identity changed')
  return { document, titles: head.titles }
}

function readCards(html) {
  const { document, titles } = publisherDocument(html, CAREERS_URL)
  requireCensys(titles.length === 1 && /\bCareers at Censys\b/i.test(titles[0])
    && document.nodes(node => /^h[1-4]$/.test(node.tag) && document.text(node) === 'Open Positions').length === 1,
  'Current Censys openings section is unavailable')
  const cards = document.nodes(node => node.tag === 'a' && document.hasClass(node, 'job-board__link')).map(node => {
    const match = ROLE_PATH.exec(node.attrs.href ?? '')
    const titles = document.nodes(child => document.hasClass(child, 'job-board__title'), node)
    const locations = document.nodes(child => document.hasClass(child, 'job-board__location'), node)
    requireCensys(match && titles.length === 1 && locations.length === 1, 'Invalid exact Censys role card')
    return { id: match[1], url: node.attrs.href, title: document.text(titles[0]), location: document.text(locations[0]) }
  }).sort((a, b) => a.id.localeCompare(b.id))
  requireCensys(cards.length > 0 && cards.length <= 96 && cards.every(card => card.title && card.location)
    && new Set(cards.map(card => card.id)).size === cards.length, 'Censys employer roster is missing, ambiguous or outside the verified scope')
  return cards
}

function readFeed(raw, cards) {
  let feed
  try { feed = JSON.parse(raw) } catch { requireCensys(false, 'Invalid public Greenhouse JSON') }
  const rows = feed?.jobs
  requireCensys(!publicAtsInventoryError(feed) && Array.isArray(rows) && rows.length === cards.length
    && feed.meta?.total === rows.length && [feed, feed.meta].every(value => value.hasMore !== true
      && ['next', 'nextPage', 'nextCursor'].every(key => value[key] == null)), 'Current Censys native roster total is incomplete')
  const byId = new Map(cards.map(card => [card.id, card]))
  requireCensys(rows.every(row => {
    const card = byId.get(String(row?.id))
    return Number.isSafeInteger(row?.id) && card && row.company_name === 'Censys' && card.url === row.absolute_url
      && card.title === text(row.title) && card.location === text(row.location?.name)
  }) && new Set(rows.map(row => row.id)).size === rows.length, 'Censys employer and native role identity or worksite disagree')
  return { ...feed, jobs: rows.toSorted((a, b) => a.id - b.id) }
}

function listedCountries(location) {
  const value = /^Remote\s*\(\s*(.*?)\s*\)$/i.exec(location)?.[1] ?? location
  if (/^(?:East Coast\s*-\s*United States \(NYC, DMV\)|West Coast\s*-\s*United States|United States\s*-\s*Washington, D\.C\. or DMV Area)$/i.test(value)) return [US]
  const countries = value.split(/\s*(?:\/|\s+or\s+)\s*/i).map(label => nativeCountryName(label) || nativeLocationCountryName(label))
  return countries.length && countries.every(Boolean) ? [...new Set(countries)] : []
}

function authoredScope(html, card) {
  const { document, titles } = publisherDocument(html, card.url)
  const headings = document.nodes(node => node.tag === 'h1' && document.text(node) === card.title)
  const locations = document.nodes(node => document.hasClass(node, 'job__location')).map(node => document.text(node))
  const descriptions = document.nodes(node => document.hasClass(node, 'job__description'))
  requireCensys(isDeepStrictEqual(titles, [`Job Application for ${card.title} at Censys`]) && headings.length === 1
    && isDeepStrictEqual(locations, [card.location]) && descriptions.length === 1, 'Exact Censys role page changed identity or worksite')
  const body = document.text(descriptions[0])
  if (card.location === 'Chicago' && /\bbased in or near Chicago strongly preferred\b/i.test(body)) return { countries: [US] }
  if (card.location === 'DMV Area' && /located in the Maryland\s*[-–—]\s*Virginia\s*[-–—]\s*Washington, D\.C\. metropolitan area/i.test(body)) {
    return { countries: [US] }
  }
  // The current ASEAN charter supplies the member boundary for this exact authored restriction.
  if (card.location === 'ASEAN Territory' && /\brequires you to be in the ASEAN region\b/i.test(body)) return { region: 'ASEAN', indiaScope: false }
  if (card.location === 'Remote (EMEA)' && /\blocated remotely within EMEA\b/i.test(body)) return { region: 'EMEA', indiaScope: null }
  const exact = /\brequires you to be in ([\p{L} .'-]+?)\s*(?:\([^)]*time zone[^)]*\))?\.(?:\s|$)/iu.exec(body)
  const country = exact && nativeCountryName(exact[1])
  return country ? { countries: [country] } : {}
}

function nativeLocationAgrees(row, card, scope) {
  if (!Array.isArray(row.offices) || hasUnhandledGreenhouseGeography(row)) return false
  const regionOffice = scope.region === 'ASEAN' ? 'Remote - APAC' : scope.region === 'EMEA' ? 'Remote - EMEA' : null
  const neutral = label => label === 'Remote' || label === regionOffice
  const knownCountry = label => scope.countries?.includes(nativeCountryName(label) || nativeLocationCountryName(label))
  return row.offices.every(office => office && (office.location == null && neutral(text(office.name))
    || knownCountry(office.location || office.name)))
    && greenhouseLocationLabels(row).every(label => text(label) === card.location || neutral(text(label)) || knownCountry(label))
}

async function reconcileRole(row, card, readRole) {
  const direct = listedCountries(card.location)
  const scope = direct.length ? { countries: direct } : authoredScope(await readRole(card.url), card)
  const agrees = nativeLocationAgrees(row, card, scope)
  const countries = agrees ? scope.countries ?? [] : []
  const indiaScope = agrees ? scope.indiaScope ?? (countries.length ? countries.includes('India') : null) : null
  return { ...card, countries, region: scope.region ?? null, indiaScope, hostedWorksiteRead: !direct.length }
}

export async function runCurrentBoard({ fetchImpl = globalThis.fetch, signal, sourceTimeoutMs = 90000 } = {}, recover) {
  signal?.throwIfAborted()
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 120000) throw new RangeError('Invalid Censys source deadline')
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const permitted = new Set([CAREERS_URL])
  const receipts = []
  const expectedContentType = url => url === FEED_URL ? 'application/json' : 'text/html'
  const transport = createHTMLTransport({ expectedContentType,
    validateURL: url => requireCensys(permitted.has(url), 'Undeclared Censys read URL') }, { signal: deadline,
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, init)
      await requireNativeHttpResponse(response, url, { context: 'Censys current publisher', signal: init.signal, callerSignal: signal ?? null })
      return response
    },
  })
  const read = async url => {
    const packet = await transport(url)
    requireCensys(packet.headers['content-type']?.split(';')[0].trim().toLowerCase() === expectedContentType(url) && packet.body.length,
      'Unexpected Censys public response format')
    receipts.push({ url, status: packet.status, bytes: packet.body.length, sha256: createHash('sha256').update(packet.body).digest('hex') })
    return new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
  }

  const publisher = await read(CAREERS_URL)
  const opening = readCards(publisher)
  permitted.add(FEED_URL)
  const feed = readFeed(await read(FEED_URL), opening)
  const cards = new Map(opening.map(card => [card.id, card]))
  const roles = []
  for (const row of feed.jobs.filter(row => !isGreenhouseProspectPost(row) && row.isListed !== false)) {
    const card = cards.get(String(row.id))
    permitted.add(card.url)
    roles.push(await reconcileRole(row, card, read))
  }
  const closing = readCards(await read(CAREERS_URL))
  requireCensys(isDeepStrictEqual(opening, closing), 'Censys employer role roster changed during verification')
  requireCensys(isDeepStrictEqual(feed, readFeed(await read(FEED_URL), closing)), 'Censys native board changed during verification')

  const qualifiedIndia = new Map(roles.filter(role => role.indiaScope === true).map(role => [role.id, role]))
  let jobs = []
  if (qualifiedIndia.size) {
    const byId = new Map(feed.jobs.map(row => [String(row.id), row]))
    const projected = { ...feed, jobs: feed.jobs.map(row => qualifiedIndia.has(String(row.id)) && !listedCountries(text(row.location.name)).includes('India')
      ? { ...row, location: { ...row.location, name: `${row.location.name}, India` } } : row) }
    const mapped = await recover({ publisher, feed: projected, signal: deadline })
    jobs = mapped.filter(job => qualifiedIndia.has(String(job.jobId))).map(job => ({ ...job,
      nativeSourceRecord: byId.get(String(job.jobId)), sourceLocationEvidence: qualifiedIndia.get(String(job.jobId)),
    }))
  }
  deadline.throwIfAborted()
  const held = roles.filter(role => role.indiaScope === null).length
  const complete = !held && jobs.length === qualifiedIndia.size
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: 'censys', configuredBoardTotal: roles.length, configuredBoardIndiaTotal: held ? null : qualifiedIndia.size,
    indiaScopeHolds: held, companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false,
    lifecycleCleanupAllowed: false, roles, receipts,
  } })
  return attachInventoryEvidence(jobs, { status: complete ? 'complete-inventory' : 'coverage-gap', surface: FEED_URL,
    firstParty: true, listingComplete: complete, pagesFetched: 2, reportedTotal: feed.meta.total,
    indiaFacetCount: held ? null : qualifiedIndia.size, lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
    reason: complete ? 'matched-censys-employer-and-native-board-with-confirmed-role-worksites'
      : 'matched-censys-employer-and-native-board-with-unresolved-role-country-or-detail-scope' })
}
