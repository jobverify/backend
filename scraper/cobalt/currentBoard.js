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

export const CAREERS_URL = 'https://www.cobalt.io/life'
export const BOARD_URL = 'https://job-boards.greenhouse.io/cobaltio'
export const FEED_URL = 'https://boards-api.greenhouse.io/v1/boards/cobaltio/jobs?content=true'
const ROLE_PATH = /^(?:https:\/\/job-boards\.greenhouse\.io)?\/cobaltio\/jobs\/(\d+)$/
const WORK_MODE = /^(?:Remote(?: - Freelancer Part Time)?|Hybrid|On[- ]?site)$/i

function requireCobalt(condition, message) {
  if (!condition) throw Object.assign(new Error(`[cobalt] ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function documentFor(html, url, titlePattern) {
  const { titles } = activeHead(html)
  if (titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
    throw Object.assign(new Error(`[cobalt] HTTP 200 access challenge at ${url}`), {
      httpStatus: 200, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const canonical = canonicals[0]?.attrs.href
  const greenhouseCanonical = url.startsWith(BOARD_URL) && canonical === url.replace(/^https:/, 'http:')
  requireCobalt(canonicals.length === 1 && (canonical === url || greenhouseCanonical)
    && titles.length === 1 && titlePattern.test(titles[0])
    && !document.nodes(node => node.tag === 'base' || node.attrs['http-equiv']?.toLowerCase() === 'refresh').length,
  'Current publisher identity changed')
  return document
}

function qualifyEmployer(html) {
  const document = documentFor(html, CAREERS_URL, /^Define the Future of Offensive Security$/i)
  const ctas = document.nodes(node => node.tag === 'a' && /^View Open Roles$/i.test(document.text(node)))
  requireCobalt(document.nodes(node => node.tag === 'img' && node.attrs.alt === 'Cobalt').length
    && ctas.length && ctas.every(node => node.attrs.href === BOARD_URL), 'Current Cobalt employer board handoff changed')
}

function hostedRoles(html) {
  const document = documentFor(html, BOARD_URL, /^Jobs at Cobalt$/i)
  requireCobalt(document.nodes(node => node.tag === 'h1' && /^Cobalt Careers\b/.test(document.text(node))).length === 1,
    'Hosted Cobalt careers heading is missing or ambiguous')
  const cards = document.nodes(node => node.tag === 'a' && ROLE_PATH.test(node.attrs.href ?? '')).map(anchor => {
    const id = ROLE_PATH.exec(anchor.attrs.href)[1]
    const titles = document.nodes(node => document.hasClass(node, 'body--medium'), anchor)
    const locations = document.nodes(node => document.hasClass(node, 'body--metadata'), anchor)
    requireCobalt(titles.length === 1 && locations.length === 1, 'Hosted Cobalt job card lacks an exact title or location')
    return { id, url: `${BOARD_URL}/jobs/${id}`, title: document.text(titles[0]), location: document.text(locations[0]) }
  }).sort((a, b) => a.id.localeCompare(b.id))
  requireCobalt(cards.length <= 64 && cards.every(card => card.title && card.location)
    && new Set(cards.map(card => card.id)).size === cards.length, 'Hosted Cobalt card scope is invalid')
  return cards
}

function nativeRoles(raw, cards) {
  let feed
  try { feed = JSON.parse(raw) } catch { requireCobalt(false, 'Invalid Cobalt Greenhouse inventory JSON') }
  requireCobalt(!publicAtsInventoryError(feed) && Array.isArray(feed?.jobs) && feed.meta?.total === feed.jobs.length
    && feed.hasMore !== true, 'Cobalt native board total is incomplete')
  requireCobalt(feed.jobs.every(row => row?.company_name === 'Cobalt' && Number.isSafeInteger(row.id) && row.id > 0)
    && new Set(feed.jobs.map(row => row.id)).size === feed.jobs.length, 'Cobalt native employer or role identity changed')
  const rows = new Map(feed.jobs.filter(row => !isGreenhouseProspectPost(row)).map(row => [String(row.id), row]))
  requireCobalt(rows.size === cards.length && cards.every(card => {
    const row = rows.get(card.id)
    return row?.isListed !== false && row?.absolute_url === card.url && typeof row.title === 'string'
      && row.title.trim() === card.title && row.location?.name === card.location
  }), 'Hosted and native Cobalt role identities, locations or totals disagree')
  return { feed: { ...feed, jobs: feed.jobs.toSorted((a, b) => a.id - b.id) }, rows }
}

function countryName(value) {
  const alias = /^(?:U\.?S\.?|U\.?S\.?A\.?|United States of America)$/i.test(value) ? 'US' : value
  return nativeCountryName(alias)
}

function labelledCountry(label) {
  const remote = /^Remote\s+-\s+([^()]+?)(?:\s+\((?:East Coast|East or Central|Freelancer Part Time)\))?$/i.exec(label)
  return remote ? countryName(remote[1].trim()) : countryName(label) || nativeLocationCountryName(label)
}

function authoredTerritory(html, card) {
  const document = documentFor(html, card.url, /^Job Application for .+ at Cobalt$/i)
  const titles = document.nodes(node => node.tag === 'h1').map(node => document.text(node))
  const locations = document.nodes(node => document.hasClass(node, 'job__location')).map(node => document.text(node))
  const descriptions = document.nodes(node => document.hasClass(node, 'job__description'))
  requireCobalt(isDeepStrictEqual(titles, [card.title]) && isDeepStrictEqual(locations, [card.location])
    && descriptions.length === 1, 'Exact Cobalt role title, worksite or description changed')
  const lines = document.nodes(node => ['li', 'p'].includes(node.tag), descriptions[0]).map(node => document.text(node))
  const explicit = lines.map(line => /^(?:Based in|Must (?:be based|reside|be located) in|This role is open to candidates based in)\s+(?:the\s+)?(.+?)\.?$/i.exec(line))
    .filter(Boolean).map(match => countryName(match[1]) ?? null)
  const excludesUS = lines.some(line => /^(?:Based|Must be based) outside(?: of)? the (?:U\.?S\.?|United States)[.!]?$/i.test(line))
  const countries = new Set(explicit)
  const country = countries.size === 1 ? countries.values().next().value : null
  return { country: excludesUS && country === 'United States' ? null : country, restriction: excludesUS ? 'outside the United States' : null }
}

async function qualifyRole(card, row, read) {
  const labels = greenhouseLocationLabels(row)
  const scopeAgrees = country => country && !hasUnhandledGreenhouseGeography(row)
    && labels.every(label => WORK_MODE.test(label) || labelledCountry(label) === country)
  const listingCountry = labelledCountry(card.location)
  if (scopeAgrees(listingCountry)) return { ...card, country: listingCountry, provenance: 'matched hosted and native location' }
  const detail = authoredTerritory(await read(card.url), card)
  const country = scopeAgrees(detail.country) ? detail.country : null
  return { ...card, country, provenance: country ? 'exact authored role worksite' : 'worksite country unresolved',
    ...(detail.restriction ? { authoredRestriction: detail.restriction } : {}) }
}

export async function runCurrentCobalt({ fetchImpl = globalThis.fetch, signal, sourceTimeoutMs = 90000 } = {}, recover) {
  signal?.throwIfAborted()
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 120000) {
    throw new RangeError('Cobalt source timeout must be between 1 and 120000 milliseconds')
  }
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const permitted = new Set([CAREERS_URL])
  const expectedContentType = url => url === FEED_URL ? 'application/json' : 'text/html'
  const receipts = []
  const transport = createHTMLTransport({ expectedContentType,
    validateURL: url => requireCobalt(permitted.has(url), 'Undeclared Cobalt read URL') }, { signal: deadline,
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, init)
      await requireNativeHttpResponse(response, url, { context: 'Cobalt current publisher', signal: init.signal, callerSignal: signal ?? null })
      return response
    },
  })
  const read = async url => {
    const packet = await transport(url)
    const type = packet.headers['content-type']?.split(';')[0].trim().toLowerCase()
    requireCobalt(type === expectedContentType(url) && packet.body.length, 'Unexpected Cobalt response type or empty body')
    receipts.push({ url, status: packet.status, bytes: packet.body.length, sha256: createHash('sha256').update(packet.body).digest('hex') })
    return new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
  }

  const employer = await read(CAREERS_URL)
  qualifyEmployer(employer)
  permitted.add(BOARD_URL)
  permitted.add(FEED_URL)
  const opening = hostedRoles(await read(BOARD_URL))
  const native = nativeRoles(await read(FEED_URL), opening)
  const roles = []
  for (const card of opening) {
    permitted.add(card.url)
    roles.push(await qualifyRole(card, native.rows.get(card.id), read))
  }
  qualifyEmployer(await read(CAREERS_URL))
  const closing = hostedRoles(await read(BOARD_URL))
  requireCobalt(isDeepStrictEqual(opening, closing), 'Hosted Cobalt board changed during verification')
  requireCobalt(isDeepStrictEqual(native.feed, nativeRoles(await read(FEED_URL), closing).feed), 'Native Cobalt board changed during verification')

  const india = new Map(roles.filter(role => role.country === 'India').map(role => [role.id, role]))
  let jobs = []
  if (india.size) {
    const projected = { ...native.feed, jobs: native.feed.jobs.map(row => {
      const role = india.get(String(row.id))
      if (role?.provenance !== 'exact authored role worksite') return row
      return { ...row, location: { ...row.location, name: `${row.location.name}, India` } }
    }) }
    const mapped = await recover({ employer, feed: projected, signal: deadline })
    jobs = mapped.filter(job => india.has(String(job.jobId))).map(job => ({ ...job,
      nativeSourceRecord: native.rows.get(String(job.jobId)), sourceLocationEvidence: india.get(String(job.jobId)),
    }))
  }
  deadline.throwIfAborted()
  const unknown = roles.filter(role => !role.country).length
  const complete = !unknown && jobs.length === india.size
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: 'cobalt', configuredBoardTotal: roles.length, configuredBoardIndiaTotal: unknown ? null : india.size,
    confirmedIndiaRoles: india.size, unqualifiedRoleCountries: unknown, companyIndiaTotal: null, companyGlobalTotal: null,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, roles, receipts,
  } })
  return attachInventoryEvidence(jobs, { status: complete ? native.feed.meta.total ? 'complete-inventory' : 'verified-empty' : 'coverage-gap',
    surface: FEED_URL, firstParty: true, listingComplete: complete, pagesFetched: 2, reportedTotal: native.feed.meta.total,
    indiaFacetCount: unknown ? null : india.size, lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
    reason: complete ? 'matched-cobalt-public-and-native-board-with-confirmed-role-countries'
      : 'matched-cobalt-public-and-native-board-with-unresolved-role-country-or-detail-scope' })
}
