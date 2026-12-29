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

export const CAREERS_URL = 'https://flatiron.com/careers'
export const POSITIONS_URL = `${CAREERS_URL}/open-positions`
export const FEED_URL = 'https://boards-api.greenhouse.io/v1/boards/flatironhealth/jobs?content=true'
const EMBED_URL = 'https://boards.greenhouse.io/embed/job_board/js?for=flatironhealth'
const ROLE_URL = `${POSITIONS_URL}/job`
const text = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
const US = 'United States'

function requireFlatiron(condition, message) {
  if (!condition) throw Object.assign(new Error(`[flatironhealth] ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function readPublisher(html, url, title, canonical = url) {
  const head = activeHead(html)
  if (head.titles.some(value => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(value))) {
    throw Object.assign(new Error(`[flatironhealth] HTTP 200 access challenge at ${url}`), {
      httpStatus: 200, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  requireFlatiron(isDeepStrictEqual(head.titles, [title]) && isDeepStrictEqual(canonicals, [canonical])
    && !document.nodes(node => node.tag === 'base' || node.attrs['http-equiv']?.toLowerCase() === 'refresh').length,
  'Current Flatiron Health publisher identity changed')
  return document
}

function verifyCareers(html) {
  const document = readPublisher(html, CAREERS_URL, 'Careers | Flatiron Health')
  const links = document.nodes(node => node.tag === 'a' && /^(?:View|Explore) open positions$/i.test(document.text(node)))
  requireFlatiron(links.length && links.every(link => link.attrs.href === POSITIONS_URL), 'Current Flatiron Health openings handoff changed')
}

function postingId(href) {
  if (!href?.startsWith(`${ROLE_URL}?gh_jid=`)) return null
  const id = href.slice(`${ROLE_URL}?gh_jid=`.length)
  return /^[1-9]\d*$/.test(id) ? id : null
}

function readPositions(html) {
  const document = readPublisher(html, POSITIONS_URL, 'Open Positions | Flatiron Health')
  const cards = []
  for (const card of document.nodes(node => node.tag === 'li')) {
    const links = card.children.filter(node => typeof node !== 'string' && !node.inert && node.tag === 'a' && postingId(node.attrs.href))
    if (!links.length) continue
    const places = card.children.filter(node => typeof node !== 'string' && !node.inert && node.tag === 'p')
    requireFlatiron(links.length === 1 && places.length === 1, 'Flatiron Health job card worksite or role link is ambiguous')
    const link = links[0]
    cards.push({ id: postingId(link.attrs.href), url: link.attrs.href, title: document.text(link), location: document.text(places[0]) })
  }
  requireFlatiron(cards.length > 0 && cards.length <= 96 && cards.every(card => card.title && card.location)
    && new Set(cards.map(card => card.id)).size === cards.length
    && document.nodes(node => node.tag === 'a' && postingId(node.attrs.href)).length === cards.length,
  'Current Flatiron Health job cards are missing, duplicated or incomplete')
  return cards
}

function verifyExactRole(html, card) {
  const document = readPublisher(html, card.url, 'Open Positions - Job Opening', ROLE_URL)
  const titles = document.nodes(node => node.tag === 'h1' && document.text(node) === card.title)
  const locations = document.nodes(node => node.tag === 'h2' && document.text(node) === card.location)
  const embeds = document.nodes(node => node.tag === 'script' && /^https:\/\/[^/]*greenhouse\.io\/embed\/job_board\/js\?/i.test(node.attrs.src ?? '')
    && !Object.hasOwn(node.attrs, 'nomodule') && /^(?:|module|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type ?? ''))
  requireFlatiron(titles.length === 1 && locations.length === 1 && embeds.length === 1 && embeds[0].attrs.src === EMBED_URL
    && document.nodes(node => node.attrs.id === 'grnhse_app').length === 1, 'Exact Flatiron Health role, worksite or active Greenhouse declaration changed')
}

function verifiedFeed(raw, cards) {
  let payload
  try { payload = JSON.parse(raw) } catch { requireFlatiron(false, 'Invalid public Greenhouse JSON') }
  const rows = payload?.jobs
  requireFlatiron(!publicAtsInventoryError(payload) && Array.isArray(rows) && rows.length === cards.length
    && payload.meta?.total === rows.length && [payload, payload.meta].every(value => value.hasMore !== true
      && ['next', 'nextPage', 'nextCursor'].every(key => value[key] == null)), 'Flatiron Health native board total is incomplete')
  const byId = new Map(cards.map(card => [card.id, card]))
  requireFlatiron(rows.every(row => {
    const card = byId.get(String(row?.id))
    return Number.isSafeInteger(row?.id) && card && row.company_name === 'Flatiron Health' && card.url === row.absolute_url
      && card.title === text(row.title) && card.location === text(row.location?.name)
  }) && new Set(rows.map(row => row.id)).size === rows.length, 'Flatiron Health employer and native role identity or worksite disagree')
  return { ...payload, jobs: rows.toSorted((a, b) => a.id - b.id) }
}

function countriesForOffices(rows) {
  const byOffice = new Map()
  for (const row of rows) for (const office of Array.isArray(row.offices) ? row.offices : []) {
    const label = text(office?.name).toLowerCase()
    const country = nativeLocationCountryName(office?.location)
    if (!label || !country) continue
    if (!byOffice.has(label)) byOffice.set(label, new Set())
    byOffice.get(label).add(country)
  }
  return new Map([...byOffice].filter(([, countries]) => countries.size === 1).map(([office, countries]) => [office, countries.values().next().value]))
}

function countryFor(label, offices) {
  const value = text(label).normalize('NFKC')
  if (/^(?:Remote - US(?: general)?|Seattle, Washington|San Francisco, California)$/i.test(value)) return US
  if (['東京', '北海道', 'リモート(東京)'].includes(value) && offices.get('tokyo office') === 'Japan') return 'Japan'
  return offices.get(value.toLowerCase()) ?? nativeCountryName(value) ?? nativeLocationCountryName(value)
}

function worksiteCountries(label, offices) {
  const countries = text(label).split(/\s+or\s+/i).map(place => countryFor(place, offices))
  return countries.length && countries.every(Boolean) ? [...new Set(countries)] : []
}

async function qualifyWorksite(row, card, offices, readRole) {
  const assigned = Array.isArray(row.offices) ? row.offices : []
  const meta = Array.isArray(row.metadata) ? row.metadata : []
  const preferences = meta.filter(field => field?.name === 'Preferred Primary Location')
  const preferred = text(preferences[0]?.value)
  const native = { ...row, metadata: meta.filter(field => field?.name !== 'Preferred Primary Location') }
  const published = worksiteCountries(card.location, offices)
  const teamOffices = assigned.map(office => ({ name: text(office?.name), address: text(office?.location) || null,
    country: countryFor(office?.location || office?.name, offices) }))
  const evidence = { ...card, preferredPrimaryLocation: preferred || null, teamOffices, countries: [], exactRoleWorksiteConfirmed: false }
  if (!published.length || !Array.isArray(row.offices) || (row.metadata != null && !Array.isArray(row.metadata))
    || preferences.length > 1 || (preferences.length && !preferred) || hasUnhandledGreenhouseGeography(native)) return evidence
  const officeLabels = new Set(teamOffices.flatMap(office => [office.name, office.address]).filter(Boolean))
  const extra = greenhouseLocationLabels(native).map(text).filter(label => label !== card.location && !officeLabels.has(label))
  if (extra.some(label => !published.includes(countryFor(label, offices)))) return evidence

  const preferredCountries = preferred ? worksiteCountries(preferred, offices) : []
  const teamCountries = teamOffices.map(office => office.country).filter(Boolean)
  if (!published.includes('India') && [...preferredCountries, ...teamCountries].includes('India')) return evidence
  const unknownTeam = teamOffices.filter(office => !office.country)
  if (unknownTeam.some(office => office.name !== 'Contingent Worker - Domestic' || office.address)) return evidence

  const secondaryNeedsCorroboration = unknownTeam.length || teamCountries.some(country => !published.includes(country))
    || (preferred && (!preferredCountries.length || preferredCountries.some(country => !published.includes(country))))
  if (secondaryNeedsCorroboration) verifyExactRole(await readRole(card.url), card)
  return { ...evidence, countries: published, exactRoleWorksiteConfirmed: Boolean(secondaryNeedsCorroboration) }
}

export async function runCurrentBoard({ fetchImpl = globalThis.fetch, signal, sourceTimeoutMs = 90000 } = {}, recover) {
  signal?.throwIfAborted()
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 120000) throw new RangeError('Invalid Flatiron Health source deadline')
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const permitted = new Set([CAREERS_URL])
  const receipts = []
  const matchType = url => url === FEED_URL ? 'application/json' : 'text/html'
  const transport = createHTMLTransport({ expectedContentType: matchType,
    validateURL: url => requireFlatiron(permitted.has(url), 'Undeclared Flatiron Health read URL') }, { signal: deadline,
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, init)
      await requireNativeHttpResponse(response, url, { context: 'Flatiron Health current publisher', signal: init.signal, callerSignal: signal ?? null })
      return response
    },
  })
  const read = async url => {
    const packet = await transport(url)
    requireFlatiron(packet.headers['content-type']?.split(';')[0].trim().toLowerCase() === matchType(url) && packet.body.length,
      'Unexpected Flatiron Health public response format')
    receipts.push({ url, status: packet.status, bytes: packet.body.length,
      sha256: createHash('sha256').update(packet.body).digest('hex') })
    return new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
  }

  const publisher = await read(CAREERS_URL)
  verifyCareers(publisher)
  permitted.add(POSITIONS_URL)
  const positions = await read(POSITIONS_URL)
  const cards = readPositions(positions)
  const witness = cards[0]
  permitted.add(witness.url)
  const first = await read(witness.url)
  verifyExactRole(first, witness)
  permitted.add(FEED_URL)
  const feed = verifiedFeed(await read(FEED_URL), cards)
  const byId = new Map(cards.map(card => [card.id, card]))
  const countries = countriesForOffices(feed.jobs)
  const roles = []
  for (const row of feed.jobs.filter(row => !isGreenhouseProspectPost(row) && row.isListed !== false)) {
    const card = byId.get(String(row.id))
    roles.push(await qualifyWorksite(row, card, countries, async url => {
      if (url === witness.url) return first
      permitted.add(url)
      return read(url)
    }))
  }
  verifyCareers(await read(CAREERS_URL))
  const closing = readPositions(await read(POSITIONS_URL))
  const sortById = (first, second) => first.id.localeCompare(second.id)
  requireFlatiron(isDeepStrictEqual(cards.toSorted(sortById), closing.toSorted(sortById)), 'Flatiron Health employer role roster changed during verification')
  verifyExactRole(await read(witness.url), witness)
  requireFlatiron(isDeepStrictEqual(feed, verifiedFeed(await read(FEED_URL), closing)), 'Flatiron Health native board changed during verification')

  const india = new Map(roles.filter(role => role.countries.includes('India')).map(role => [role.id, role]))
  let jobs = []
  if (india.size) {
    const matching = await recover({ publisher, positions, witness: { url: witness.url, html: first }, feed, signal: deadline })
    jobs = matching.filter(job => india.has(String(job.jobId))).map(job => ({ ...job, sourceLocationEvidence: india.get(String(job.jobId)) }))
  }
  deadline.throwIfAborted()
  const held = roles.filter(role => !role.countries.length).length
  const complete = !held && jobs.length === india.size
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { source: 'flatironhealth',
    configuredBoardTotal: roles.length, configuredBoardIndiaTotal: held ? null : india.size, unresolvedWorksites: held,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false, roles, receipts } })
  return attachInventoryEvidence(jobs, { status: complete ? 'complete-inventory' : 'coverage-gap', surface: FEED_URL,
    firstParty: true, listingComplete: complete, pagesFetched: 2, reportedTotal: feed.meta.total,
    indiaFacetCount: held ? null : india.size, lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
    reason: complete ? 'matched-flatiron-employer-and-native-board-with-confirmed-published-worksites'
      : 'matched-flatiron-employer-and-native-board-with-unresolved-worksite-or-detail-scope' })
}
