import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { greenhouseLocationLabels, hasNativeIndiaLocation, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'

export const CAREERS_URL = 'https://www.boku.com/careers/'
export const FEED_URL = 'https://boards-api.greenhouse.io/v1/boards/boku/jobs?content=true'
const ROSTER_URL = 'https://www.boku.com/wp-admin/admin-ajax.php'
const CLIENT_URL = 'https://www.boku.com/wp-content/themes/boku/custom-builder/page-builder/layouts/career-roles/career-roles.js?ver=1784567978'
const CLIENT_SHA256 = '45cf0560966c652063306b564ac9574aea09c50fd287e013529e943db80c1b9a'
const APPLY_URL = /^https:\/\/boards\.greenhouse\.io\/boku\/jobs\/(\d+)\?gh_jid=\1$/
const DETAIL_URL = /^https:\/\/www\.boku\.com\/careers\/[a-z0-9-]+\/$/
const CITY_COUNTRIES = new Map([['London', 'United Kingdom'], ['Dublin', 'Ireland']])
const OFFICE_ADDRESS_EXCEPTIONS = new Map([
  [6093393004, { worksite: 'Taipei, Taiwan', officeId: 4037615004, name: 'Taiwan', address: 'Taiwan, Eastern Cape, South Africa' }],
  [6264079004, { worksite: 'Thailand', officeId: 4042026004, name: 'Thailand', address: 'Thailand, Cotabato, Philippines' }],
])
const text = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
const titleKey = value => text(value).replace(/ [\u2013\u2014] /g, ' - ')
const digest = body => createHash('sha256').update(body).digest('hex')

function requireBoku(condition, message) {
  if (!condition) throw Object.assign(Error(`[boku] ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}

function officialDocument(html, url) {
  const titles = activeHead(html).titles
  if (titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
    throw Object.assign(Error(`[boku] HTTP 200 access challenge at ${url}`), {
      httpStatus: 200, accessChallenge: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  requireBoku(isDeepStrictEqual(canonicals, [url]) && !document.nodes(node => node.tag === 'base'
    || node.attrs['http-equiv']?.toLowerCase() === 'refresh').length, 'Current official page identity changed')
  return { document, titles }
}

function only(nodes, label) {
  requireBoku(nodes.length === 1, `Missing or ambiguous ${label}`)
  return nodes[0]
}

function readJSON(body) {
  try { return JSON.parse(body) } catch { requireBoku(false, 'Invalid public JSON response') }
}

function readCards(document, subtree) {
  const cards = document.nodes(node => node.tag === 'li' && document.hasClass(node, 'block-career-roles__item'), subtree)
  return cards.map(card => {
    const link = only(document.nodes(node => node.tag === 'a' && document.hasClass(node, 'block-career-roles__item-link'), card), 'role title link')
    const apply = only(document.nodes(node => node.tag === 'a' && document.hasClass(node, 'block-career-roles__apply'), card), 'role application link')
    const meta = only(document.nodes(node => node.tag === 'p' && document.hasClass(node, 'block-career-roles__item-meta'), card), 'role worksite')
    const title = text(document.text(link)), location = text(document.text(meta)), detailURL = link.attrs.href
    const applyURL = apply.attrs['data-apply-url'], id = APPLY_URL.exec(applyURL)?.[1]
    requireBoku(id && DETAIL_URL.test(detailURL) && apply.attrs.href === detailURL && title && location
      && text(card.attrs['data-location']) === location, 'Published role identity or worksite changed')
    return { id, title, location, detailURL, applyURL }
  })
}

function declaredPages(document, page, subtree) {
  const buttons = document.nodes(node => node.tag === 'button' && document.hasClass(node, 'numbered-pagination__page'), subtree)
  if (page === 1 && !buttons.length) return 1
  const numbers = buttons.map(node => Number(node.attrs['data-career-roles-page']))
  const selected = buttons.filter(node => document.hasClass(node, 'is-active')).map(node => Number(node.attrs['data-career-roles-page']))
  requireBoku(numbers.length >= 2 && numbers.length <= 8 && numbers.every((number, index) => number === index + 1)
    && isDeepStrictEqual(selected, [page]), 'Published roster pagination changed')
  return numbers.length
}

async function readRoster(read) {
  const { document, titles } = officialDocument(await read(CAREERS_URL), CAREERS_URL)
  requireBoku(titles.length === 1 && /^Boku Careers\b/i.test(titles[0]), 'Boku careers identity changed')
  const section = only(document.nodes(node => node.tag === 'section' && Object.hasOwn(node.attrs, 'data-career-roles')), 'public role section')
  const list = only(document.nodes(node => node.tag === 'ul' && Object.hasOwn(node.attrs, 'data-career-roles-list'), section), 'public role list')
  const cards = readCards(document, list), pageCount = declaredPages(document, 1, section)
  if (pageCount > 1) {
    const client = only(document.nodes(node => node.tag === 'script' && node.attrs.id === 'page-block-career-roles-js'), 'public role list client')
    const { 'data-ajax-url': url, 'data-nonce': nonce, 'data-apply-label': applyLabel } = section.attrs
    requireBoku(client.attrs.src === CLIENT_URL && url === ROSTER_URL && /^[a-f0-9]{10}$/.test(nonce)
      && applyLabel === 'Apply', 'Current public roster client declaration changed')
    requireBoku(digest(await read(CLIENT_URL)) === CLIENT_SHA256, 'Current public roster client program changed')
    for (let page = 2; page <= pageCount; page++) {
      // This reviewed public action only returns the next unfiltered role-list page.
      const form = new FormData()
      for (const [name, value] of Object.entries({ action: 'goodface_career_roles', nonce, apply_label: applyLabel, paged: String(page) })) form.append(name, value)
      const payload = readJSON(await read(ROSTER_URL, form))
      requireBoku(payload?.success === true && payload.data?.pages === pageCount
        && typeof payload.data.rows === 'string' && typeof payload.data.pagination === 'string', 'Public roster page response changed')
      requireBoku(declaredPages(readNativeDocument(payload.data.pagination), page) === pageCount, 'Public roster page identity changed')
      cards.push(...readCards(readNativeDocument(payload.data.rows)))
    }
  }
  requireBoku(cards.length > 0 && new Set(cards.map(card => card.id)).size === cards.length, 'Public role roster is empty or repeats an identity')
  return cards.toSorted((a, b) => a.id.localeCompare(b.id))
}

function readFeed(raw, cards) {
  const feed = readJSON(raw), rows = feed?.jobs
  const byId = new Map(cards.map(card => [card.id, card]))
  requireBoku(!publicAtsInventoryError(feed) && Array.isArray(rows) && rows.length === cards.length
    && feed.meta?.total === rows.length && [feed, feed.meta].every(value => value.hasMore !== true
      && ['next', 'nextPage', 'nextCursor'].every(key => value[key] == null)), 'Public Greenhouse inventory is incomplete')
  requireBoku(new Set(rows.map(row => row?.id)).size === rows.length && rows.every(row => {
    const card = byId.get(String(row?.id))
    return Number.isSafeInteger(row?.id) && card && row.company_name === 'Boku' && row.absolute_url === card.applyURL
      && titleKey(row.title) === titleKey(card.title) && text(row.location?.name) === card.location
  }), 'Published and native Boku role identities or worksites disagree')
  return { ...feed, jobs: rows.toSorted((a, b) => a.id - b.id) }
}

function worksiteCountries(label) {
  const parts = label.split(/\s+\/\s+/)
  const countries = parts.map(part => {
    const explicit = CITY_COUNTRIES.get(part) || nativeLocationCountryName(part)
    if (hasNativeIndiaLocation(part)) return (!explicit && !part.includes(',')) || explicit === 'India' ? 'India' : null
    return explicit
  })
  return countries.length && countries.every(Boolean) ? [...new Set(countries)] : []
}

function authoredWorksite(html, card) {
  const { document, titles } = officialDocument(html, card.detailURL)
  const title = only(document.nodes(node => node.tag === 'h1' && document.hasClass(node, 'careers-single__title')), 'authored role title')
  const meta = document.nodes(node => document.hasClass(node, 'careers-single__meta-item')).map(node => text(document.text(node)))
  const content = only(document.nodes(node => document.hasClass(node, 'careers-single__content')), 'authored role body')
  if (!isDeepStrictEqual(titles, [`${card.title} - Boku`]) || text(document.text(title)) !== card.title
      || !meta.includes(card.location)) return false
  return card.location !== 'London / Dublin'
    || /based in London, UK \(hybrid\) or Dublin, Ireland \(remote\)/.test(document.text(content))
}

async function verifyScope(row, card, read) {
  const countries = worksiteCountries(card.location), exception = OFFICE_ADDRESS_EXCEPTIONS.get(row.id)
  const files = Array.isArray(row.offices) ? row.offices : []
  const exceptions = files.filter(office => exception?.worksite === card.location && office?.id === exception.officeId
    && office.name === exception.name && office.location === exception.address)
  const needsDetail = exceptions.length > 0 || card.location === 'London / Dublin'
  const verifiedDetail = needsDetail && authoredWorksite(await read(card.detailURL), card)
  const scoped = { ...row, offices: files.map(office => verifiedDetail && exceptions.includes(office) ? { ...office, location: null } : office) }
  const compatible = countries.length && Array.isArray(row.offices) && !hasUnhandledGreenhouseGeography(row)
    && (!needsDetail || verifiedDetail) && scoped.offices.every(office => office && text(office.name))
    && [...greenhouseLocationLabels(scoped), ...scoped.offices.map(office => text(office.name))].every(label => {
      const place = worksiteCountries(label)
      return place.length && place.every(country => countries.includes(country))
    })
  return { id: row.id, countries: compatible ? countries : [], indiaScope: compatible ? countries.includes('India') : null,
    authoredDetailURL: verifiedDetail ? card.detailURL : null, matchedAddressExceptions: verifiedDetail ? exceptions : [] }
}

export async function runCurrentBoard({ fetchImpl = globalThis.fetch, signal, sourceTimeoutMs = 90000 } = {}, recover) {
  signal?.throwIfAborted()
  requireBoku(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'Invalid source deadline')
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const receipts = []
  const read = async (url, form) => {
    const mime = url === FEED_URL || url === ROSTER_URL ? 'application/json' : url === CLIENT_URL ? 'application/javascript' : 'text/html'
    const transport = createHTMLTransport({ expectedContentType: () => mime, validateURL: value => {
      requireBoku(value === url && ([CAREERS_URL, CLIENT_URL, FEED_URL, ROSTER_URL].includes(value) || DETAIL_URL.test(value)), 'Undeclared public read URL')
      requireBoku(Boolean(form) === (value === ROSTER_URL), 'Unexpected public request method')
    } }, { signal: deadline, fetchImpl: async (value, init) => {
      const response = await fetchImpl(value, form ? { ...init, method: 'POST', body: form } : init)
      await requireNativeHttpResponse(response, value, { context: 'Boku current public inventory', signal: init.signal, callerSignal: signal ?? null })
      return response
    } })
    const packet = await transport(url)
    requireBoku(packet.body.length && packet.headers['content-type']?.split(';')[0].trim().toLowerCase() === mime, 'Unexpected public response format')
    receipts.push({ url, method: form ? 'POST' : 'GET', status: packet.status, sha256: digest(packet.body), bytes: packet.body.length })
    return new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
  }

  const roster = await readRoster(read), feed = readFeed(await read(FEED_URL), roster)
  const byId = new Map(roster.map(card => [card.id, card]))
  const roles = []
  for (const row of feed.jobs.filter(row => !isGreenhouseProspectPost(row) && row.isListed !== false)) {
    roles.push(await verifyScope(row, byId.get(String(row.id)), read))
  }
  const closing = await readRoster(read)
  requireBoku(isDeepStrictEqual(roster, closing) && isDeepStrictEqual(feed, readFeed(await read(FEED_URL), closing)),
    'Published Boku inventory changed during verification')

  const india = new Map(roles.filter(role => role.indiaScope === true).map(role => [String(role.id), role]))
  const candidates = feed.jobs.filter(row => india.has(String(row.id)))
  const jobs = india.size ? (await recover({ ...feed, jobs: candidates, meta: { ...feed.meta, total: candidates.length } }, deadline))
    .filter(job => india.has(String(job.jobId))).map(job => ({ ...job,
    sourceLocationEvidence: india.get(String(job.jobId)), lifecycleCleanupAllowed: false, sourceScopeComplete: false,
  })) : []
  const held = roles.filter(role => role.indiaScope === null).length
  const complete = !held && jobs.length === india.size && jobs.every(job => job.sourceListingComplete !== false && hasSourceDescription(job))
  if (!complete) for (const job of jobs) job.sourceListingComplete = false
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { source: 'boku', roles, receipts, nativeRecords: feed.jobs,
    configuredBoardTotal: roles.length, configuredBoardIndiaTotal: held ? null : india.size, indiaScopeHolds: held,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { status: complete ? 'complete-inventory' : 'coverage-gap', surface: FEED_URL,
    firstParty: true, listingComplete: complete, pagesFetched: receipts.length, reportedTotal: feed.meta.total,
    indiaFacetCount: held ? null : india.size, lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
    reason: complete ? 'matched-boku-published-and-native-rosters-with-verified-worksites' : 'boku-role-country-or-description-unresolved',
  })
}
