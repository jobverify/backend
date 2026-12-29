import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { greenhouseLocationLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'

export const SOURCE = 'duda'
export const COMPANY = 'Duda'
export const CAREERS_URL = 'https://www.duda.co/careers'
export const BOARD_URL = 'https://boards-api.greenhouse.io/v1/boards/duda/jobs?content=true'
const EMBED_URL = 'https://boards.greenhouse.io/embed/job_board/js?for=duda'
const ROLE_LIMIT = 36
const AMBIGUOUS_LOCATION = /\b(?:worldwide|global|anywhere|all locations|multiple locations|remote|apac|emea|latam)\b/i

function requireDuda(condition, message) {
  if (!condition) throw Object.assign(new Error(`[${SOURCE}] ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function one(nodes, description) {
  requireDuda(nodes.length === 1, `Current publisher ${description} is missing or ambiguous`)
  return nodes[0]
}

function qualifiedDocument(html, url, titlePattern) {
  const head = activeHead(html)
  if (head.titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
    throw Object.assign(new Error(`[${SOURCE}] HTTP 200 access challenge at ${url}`), {
      httpStatus: 200, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  const document = readNativeDocument(html)
  const canonical = one(document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'canonical URL')
  requireDuda(canonical.attrs.href === url && head.titles.length === 1 && titlePattern.test(head.titles[0])
    && !document.nodes(node => node.tag === 'base' || node.attrs['http-equiv']?.toLowerCase() === 'refresh').length,
  'Current Duda publisher identity changed')
  return document
}

function boardDeclaration(document) {
  const embeds = document.nodes(node => node.tag === 'script' && /^https:\/\/[^/]*greenhouse\.io\/embed\/job_board\/js\?/i.test(node.attrs.src ?? '')
    && !Object.hasOwn(node.attrs, 'nomodule') && /^(?:|module|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type ?? ''))
  if (!embeds.length) return false
  requireDuda(embeds.length === 1 && embeds[0].attrs.src === EMBED_URL
    && document.nodes(node => node.attrs.id === 'grnhse_app').length === 1, 'The active Duda Greenhouse declaration changed')
  return true
}

function readCareers(html) {
  const document = qualifiedDocument(html, CAREERS_URL, /^Duda Careers\b/i)
  one(document.nodes(node => node.tag === 'h2' && document.text(node) === 'Current Job Openings'), 'openings heading')
  const list = one(document.nodes(node => document.hasClass(node, 'jobs-list')), 'role list')
  const select = one(document.nodes(node => node.tag === 'select' && document.hasClass(node, 'countries-list')), 'country filter')
  const countries = new Map()
  for (const option of document.nodes(node => node.tag === 'option', select)) {
    const code = option.attrs.value
    if (code === 'all') continue
    const label = document.text(option)
    const country = nativeCountryName(code)
    const countryLabel = nativeCountryName(label === 'USA' ? 'US' : label)
    requireDuda(country && countryLabel === country && !countries.has(code), 'Duda publisher country filter changed')
    countries.set(code, country)
  }
  const cardNodes = document.nodes(node => document.hasClass(node, 'job-box'), list)
  requireDuda(cardNodes.length <= ROLE_LIMIT && cardNodes.length === document.nodes(node => document.hasClass(node, 'job-box')).length,
    'The Duda publisher card list exceeds its verified scope')
  const cards = cardNodes.map(card => {
    const anchor = one(document.nodes(node => node.tag === 'a' && node.attrs.href, card), 'job card link')
    const match = /^(?:https:\/\/www\.duda\.co)?\/careers\/(\d+)$/.exec(anchor.attrs.href)
    requireDuda(match, 'Job card does not declare an exact first-party role')
    const title = document.text(one(document.nodes(node => document.hasClass(node, 'title'), anchor), 'job card title'))
    const location = document.text(one(document.nodes(node => document.hasClass(node, 'location'), anchor), 'job card location'))
    const codes = card.attrs.class.split(/\s+/).filter(code => countries.has(code))
    requireDuda(title && location && !AMBIGUOUS_LOCATION.test(location) && codes.length === 1, 'Job card worksite is ambiguous')
    return { id: match[1], url: `${CAREERS_URL}/${match[1]}`, title, location, country: countries.get(codes[0]) }
  }).sort((a, b) => a.id.localeCompare(b.id))
  requireDuda(new Set(cards.map(card => card.id)).size === cards.length, 'Duplicate role cards in the Duda opening list')
  return { directBoardDeclaration: boardDeclaration(document), cards }
}

function readRole(html, card) {
  const document = qualifiedDocument(html, card.url, /\bat Duda$/i)
  const hero = one(document.nodes(node => document.hasClass(node, 'job-hero')), 'role header')
  const title = document.text(one(document.nodes(node => node.tag === 'h1', hero), 'role title'))
  const location = document.text(one(document.nodes(node => document.hasClass(node, 'location'), hero), 'role worksite'))
  requireDuda(title === card.title && location === card.location, 'Employer card and exact role worksite disagree')
  return boardDeclaration(document)
}

function readBoard(text, cards) {
  let payload
  try { payload = JSON.parse(text) } catch { requireDuda(false, 'Invalid Duda Greenhouse JSON') }
  requireDuda(!publicAtsInventoryError(payload) && Array.isArray(payload?.jobs)
    && payload.meta?.total === payload.jobs.length && payload.hasMore !== true, 'Duda Greenhouse board total is incomplete')
  requireDuda(payload.jobs.every(row => row?.company_name === COMPANY && Number.isSafeInteger(row.id) && row.id > 0)
    && new Set(payload.jobs.map(row => row.id)).size === payload.jobs.length, 'Duda Greenhouse employer or role identity changed')
  const liveRoles = payload.jobs.filter(row => !isGreenhouseProspectPost(row))
  requireDuda(liveRoles.length === cards.length, 'Duda publisher and native board totals disagree')
  const cardsById = new Map(cards.map(card => [card.id, card]))
  const roles = liveRoles.map(row => {
    const card = cardsById.get(String(row.id))
    requireDuda(card && [card.url, `${card.url}?gh_jid=${card.id}`].includes(row.absolute_url)
      && typeof row.title === 'string' && row.title.trim() === card.title
      && row.location?.name === card.location && row.isListed !== false,
    'Duda publisher and native role identity or worksite disagree')
    requireDuda(Array.isArray(row.offices) && row.offices.length && !hasUnhandledGreenhouseGeography(row), 'Duda role office scope is incomplete')
    const offices = row.offices.map(office => office?.location)
    requireDuda(offices.every(location => nativeLocationCountryName(location) === card.country)
      && row.offices.some(office => typeof office?.name === 'string' && office.name.split(',')[0].trim() === card.location),
    'Duda role office country does not corroborate its published location')
    requireDuda(greenhouseLocationLabels(row).every(label => label === card.location || offices.includes(label)
      || nativeCountryName(label) === card.country), 'Duda role contains an additional or unresolved location')
    return { ...card, offices }
  }).sort((a, b) => a.id.localeCompare(b.id))
  return { payload: { ...payload, jobs: payload.jobs.toSorted((a, b) => a.id - b.id) }, roles }
}

export async function runCurrentCareers({ fetchImpl = globalThis.fetch, signal, sourceTimeoutMs = 90000 } = {}) {
  signal?.throwIfAborted()
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 120000) {
    throw new RangeError('Duda source timeout must be between 1 and 120000 milliseconds')
  }
  const runSignal = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const permitted = new Set([CAREERS_URL])
  const expectedContentType = url => url === BOARD_URL ? 'application/json' : 'text/html'
  const receipts = []
  const transport = createHTMLTransport({ expectedContentType, validateURL: url => requireDuda(permitted.has(url), 'Undeclared Duda read URL') }, {
    signal: runSignal,
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, init)
      await requireNativeHttpResponse(response, url, { context: 'Duda current publisher', signal: init.signal, callerSignal: signal ?? null })
      return response
    },
  })
  const read = async url => {
    const receipt = await transport(url)
    const mime = receipt.headers['content-type']?.split(';')[0].trim().toLowerCase()
    requireDuda(mime === expectedContentType(url) && receipt.body.length, 'Unexpected Duda HTTP response type or empty body')
    receipts.push({ url, status: receipt.status, bytes: receipt.body.length,
      sha256: createHash('sha256').update(receipt.body).digest('hex') })
    return new TextDecoder('utf-8', { fatal: true }).decode(receipt.body)
  }

  const opening = readCareers(await read(CAREERS_URL))
  let boardBound = opening.directBoardDeclaration
  for (const card of opening.cards) {
    permitted.add(card.url)
    if (readRole(await read(card.url), card)) boardBound = true
  }
  requireDuda(boardBound, 'Current Duda publisher does not declare its Greenhouse board')
  permitted.add(BOARD_URL)
  const nativeOpening = readBoard(await read(BOARD_URL), opening.cards)
  const closing = readCareers(await read(CAREERS_URL))
  requireDuda(isDeepStrictEqual(opening, closing), 'Duda employer list changed during verification')
  const nativeClosing = readBoard(await read(BOARD_URL), closing.cards)
  requireDuda(isDeepStrictEqual(nativeOpening.payload, nativeClosing.payload), 'Duda native board changed during verification')

  const indiaIds = new Set(nativeOpening.roles.filter(role => role.country === 'India').map(role => role.id))
  let jobs = []
  if (indiaIds.size) {
    const mapped = await createPublishingGapAtsScraper({ source: SOURCE, companyName: COMPANY, companyCareerPage: CAREERS_URL,
      companyDomain: 'duda.co', atsPlatform: 'greenhouse', boardToken: SOURCE, sourceScopeComplete: false,
    }).run({ fetchJson: async () => nativeOpening.payload, signal: runSignal })
    jobs = mapped.filter(job => indiaIds.has(String(job.jobId)))
    requireDuda(jobs.length === indiaIds.size, 'Verified India role details could not all be normalized')
  }
  runSignal.throwIfAborted()
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: SOURCE, publisher: CAREERS_URL, nativeBoard: BOARD_URL, matchedPublisherSnapshots: 2, matchedNativeSnapshots: 2,
    configuredBoardTotal: nativeOpening.roles.length, configuredBoardIndiaTotal: indiaIds.size,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    applicationAccessVerified: false, roles: nativeOpening.roles, receipts,
  } })
  return attachInventoryEvidence(jobs, { status: nativeOpening.payload.meta.total ? 'complete-inventory' : 'verified-empty',
    surface: BOARD_URL, firstParty: true, listingComplete: true, pagesFetched: 2,
    reportedTotal: nativeOpening.payload.meta.total, indiaFacetCount: indiaIds.size, lifecycleCleanupAllowed: false,
    verifiedAt: new Date().toISOString(), reason: 'matched-duda-publisher-and-native-board-with-role-office-countries' })
}
