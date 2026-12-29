import { parse } from 'acorn'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { countryName, nodeText, normalizeText, originalLinks, plainHTML, postingDate } from '../../scraper-support/native-sources/jobPostingData.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readCurrentModels } from '../dxc.workday/currentModels20261120.js'

export const source = 'clevelandcliffs'
export const company = 'Cleveland-Cliffs'
export const home = 'https://careers.clevelandcliffs.com/'
export const search = `${home}job-search-results/`
export const publicApi = 'https://jobsapi-internal.m-cloud.io/api/job'
export const pageSize = 25

const portalFilter = 'ats_portalid:ClevelandCliffs-Workday-External~Manual'
const nativeOrigin = new URL(home).origin
const org = 2205
const maxPages = 24
const clients = new Map([
  ['/wp-content/plugins/cws/js/cws.js', '883693179f4dc74da4baf5f0e2609eed9d3da6f007774cd17d6aae941bb984ef'],
  ['/wp-content/plugins/cws/js/cws.jobs.js', '91573d995bc2f00d04f8c894400e6d51b763b8386fde2db0688d374fad083a98'],
])
const titles = new Map([[home, 'Cleveland-Cliffs Careers'], [search, 'Search Jobs at Cleveland-Cliffs']])
const literalKeys = new Set(['org_id', 'jobdetail_path', 'limit', 'sortfield', 'sortorder', 'filters', 'use_boolean_search',
  'disable_fuzzy', 'dynamic_criteria', 'inc_facetcount', 'node', 'boost', 'filter_od'])
const contractError = message => firstPartyFailure(source, message, { failureKind: 'surface_drift_or_fail_closed' })
const need = (value, message) => { if (!value) throw contractError(message) }
const callName = node => node?.type === 'Identifier' ? node.name
  : node?.type === 'MemberExpression' && !node.computed ? `${callName(node.object)}.${node.property.name}` : null

export function publicPage(offset, state) {
  need(Number.isSafeInteger(offset) && offset >= 1 && (offset - 1) % pageSize === 0, 'Invalid public pagination offset')
  const url = new URL(publicApi)
  url.searchParams.set('sortfield', 'open_date')
  url.searchParams.set('sortorder', 'descending')
  if (state) {
    need(/^[A-Z]{2}$/.test(state), 'Invalid public State value')
    url.searchParams.append('facet[]', `primary_state:${state}`)
  }
  url.searchParams.append('facet[]', portalFilter)
  for (const [key, value] of Object.entries({ Limit: String(pageSize), Organization: String(org),
    offset: String(offset), callback: 'CWS.jobs.jobCallback' })) url.searchParams.set(key, value)
  return url.href
}

function literal(node) {
  if (node?.type === 'Literal' && !node.regex && typeof node.value !== 'bigint') return node.value
  if (node?.type === 'ArrayExpression') return node.elements.map(literal)
  throw contractError('Nonliteral public search directive')
}

function jobOptions(node) {
  need(node?.type === 'ObjectExpression', 'Nonliteral public search options')
  const values = new Map()
  for (const item of node.properties) {
    need(item.type === 'Property' && !item.computed && item.kind === 'init', 'Ambiguous public search option')
    const name = item.key.name ?? item.key.value
    if (!literalKeys.has(name)) continue
    need(!values.has(name), 'Duplicate public search option')
    values.set(name, literal(item.value))
  }
  return Object.fromEntries(values)
}

function searchDirectives(document) {
  const calls = new Map(['set_api', 'set_options', 'sortby'].map(key => [key, []]))
  for (const script of document.nodes(node => node.tag === 'script' && !node.attrs.src && !Object.hasOwn(node.attrs, 'nomodule')
    && ['', 'text/javascript', 'application/javascript', 'module'].includes(node.attrs.type ?? ''))) {
    const queue = [parse(script.raw, { ecmaVersion: 'latest', sourceType: script.attrs.type === 'module' ? 'module' : 'script' })]
    while (queue.length) {
      const node = queue.pop()
      if (!node || typeof node !== 'object') continue
      if (node.type === 'CallExpression') {
        const name = callName(node.callee)
        if (name === 'CWS.add_filter') {
          need(!['search_criteria', 'search_url', 'search_ajax'].includes(node.arguments[0]?.value), 'Current public search overrides its query')
        }
        const method = name?.startsWith('CWS.jobs.') && name.slice(9)
        if (calls.has(method)) calls.get(method).push(method === 'set_options' ? node.arguments.map(jobOptions) : node.arguments.map(literal))
      }
      if (node.type === 'Literal') continue
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) queue.push(...value)
        else if (value && typeof value === 'object') queue.push(value)
      }
    }
  }
  return calls
}

function readPublisher(body, url) {
  if (/Incapsula incident ID|<title>Just a moment|cf-chl|<title>Access Denied/i.test(body)) {
    throw firstPartyFailure(source, 'Publisher returned an access interstitial', { failureKind: 'blocked_or_access_denied' })
  }
  let page
  try { page = readCurrentModels(body) } catch { throw contractError('Publisher document changed') }
  const { dom, canonical, models } = page
  const { _XC_CONFIG: publisher, cws_opts: options } = models
  const pageTitles = dom.nodes(node => node.tag === 'title').map(nodeText)
  need(canonical === url && pageTitles.length === 1 && pageTitles[0] === titles.get(url)
    && publisher?.org === source && publisher.org_name === company && publisher.env === 'prod'
    && options?.org === String(org) && options.smartPost_org === String(org)
    && options.job_detail_path === '/job' && `${options.api}job` === publicApi, 'Exact employer, tenant or page identity changed')
  return dom
}

function readSearch(body) {
  const dom = readPublisher(body, search)
  const directives = searchDirectives(dom)
  const apiCalls = directives.get('set_api')
  need(apiCalls.length > 0 && apiCalls.every(args => args.length === 1 && `${normalizeText(args[0])}job` === publicApi), 'Declared search API changed')
  const order = directives.get('sortby')
  need(order.length > 0 && order.every(args => args.length === 2 && args[0] === 'open_date' && args[1] === 'descending'), 'Declared search ordering changed')
  const collectedOptions = directives.get('set_options')
  need(collectedOptions.every(args => args.length === 1), 'Ambiguous public search options')
  const options = collectedOptions.map(args => args[0])
  const scoped = options.filter(value => Object.hasOwn(value, 'filters'))
  need(scoped.length === 1 && Array.isArray(scoped[0].filters) && scoped[0].filters.length === 1 && scoped[0].filters[0] === portalFilter
    && scoped[0].org_id === String(org) && scoped[0].dynamic_criteria === false
    && scoped[0].disable_fuzzy === false && scoped[0].use_boolean_search === false
    && options.some(value => value.limit === pageSize), 'Declared public posting scope changed')
  const expected = { org_id: String(org), jobdetail_path: '/job', limit: pageSize, sortfield: 'open_date', sortorder: 'descending',
    use_boolean_search: false, disable_fuzzy: false, dynamic_criteria: false, inc_facetcount: false, node: '', boost: '', filter_od: '' }
  need(options.every(value => Object.entries(expected).every(([key, wanted]) => !Object.hasOwn(value, key) || value[key] === wanted)), 'Declared search calculation changed')

  const filters = dom.nodes(node => node.tag === 'select' && node.attrs['data-facet'] === 'primary_state'
    && node.attrs.name === 'primary_state' && node.attrs['data-param'] === 'facet')
  need(filters.length === 1, 'Unique public State filter missing')
  const choices = dom.nodes(node => node.tag === 'option' && node.attrs.value, filters[0])
  need(choices.length > 0 && choices.length <= 24 && choices.every(choice => /^[A-Z]{2}$/.test(choice.attrs.value)
    && !Object.hasOwn(choice.attrs, 'disabled') && !Object.hasOwn(choice.attrs, 'selected')), 'Public State option set changed')
  const states = choices.map(choice => choice.attrs.value)
  need(new Set(states).size === states.length, 'Duplicate public State option')

  const scripts = dom.nodes(node => node.tag === 'script' && node.attrs.src).map(node => new URL(node.attrs.src, search))
  const programUrls = [...clients].map(([path, digest]) => {
    const matches = scripts.filter(url => url.origin === nativeOrigin && url.pathname === path && !url.hash
      && !url.username && !url.password && /^\?ver=[0-9.-]+$/.test(url.search))
    need(matches.length === 1, 'Exact declared search client changed')
    return { url: matches[0].href, digest }
  })
  return { states, programUrls }
}

function ownJobUrl(raw, id) {
  if (typeof raw !== 'string' || !URL.canParse(raw, home)) return null
  const url = new URL(raw, home)
  return url.origin === nativeOrigin && !url.username && !url.password && !url.search && !url.hash
    && new RegExp(`^/job/${id}/[^/]+/$`).test(url.pathname) ? url.href : null
}

function readPage(body, offset, state) {
  const callback = body.match(/^\s*CWS\.jobs\.jobCallback\((.*)\);?\s*$/s)
  need(callback, 'Exact public JSONP callback changed')
  let page
  try { page = JSON.parse(callback[1]) } catch { throw contractError('Public posting data is malformed') }
  need(Number.isSafeInteger(page?.totalHits) && page.totalHits >= 0 && Array.isArray(page.queryResult)
    && page.queryResult.length === Math.min(pageSize, Math.max(0, page.totalHits - offset + 1)), 'Public posting count or page length changed')
  need(page.queryResult.every(row => row && /^[1-9]\d{0,14}$/.test(String(row.id)) && typeof row.ref === 'string'
    && normalizeText(row.ref) && typeof row.title === 'string' && normalizeText(row.title) && ownJobUrl(row.url, row.id)
    && row.scout_orgid === org && (row.ats_portalid === 'ClevelandCliffs-Workday-External' && row.company_name === company
      || row.ats_portalid === 'Manual' && [company, 'Cannon Automotive Solutions'].includes(row.company_name))
    && (!state || row.primary_state === state)), 'Public posting identity or selected State changed')
  return page
}

async function stateRoster(states, fetchPage) {
  const rows = new Map()
  const totals = new Map()
  const duplicates = new Set()
  for (const state of states) {
    let count = 0
    for (let index = 0; index < maxPages; index++) {
      const offset = index * pageSize + 1
      const page = await fetchPage(offset, state)
      if (!totals.has(state)) totals.set(state, page.totalHits)
      need(totals.get(state) === page.totalHits, 'Public State total changed during pagination')
      for (const row of page.queryResult) {
        const id = String(row.id)
        if (rows.has(id)) duplicates.add(id)
        else rows.set(id, row)
        count++
      }
      if (count === page.totalHits) break
    }
    need(count === totals.get(state), 'Public State inventory exceeded the bounded page window')
  }
  return { rows, totals, duplicates }
}

const fingerprint = row => JSON.stringify([row.id, row.ref, row.title, row.url, row.company_name, row.ats_portalid, row.entity_status,
  row.primary_country, row.primary_state, row.primary_city, row.primary_location, row.location_type, row.compliment, row.addtnl_locations])
const contains = (rows, row) => rows.has(String(row.id)) && fingerprint(rows.get(String(row.id))) === fingerprint(row)

function places(row) {
  const primary = countryName(row.primary_country)
  const complement = countryName(row.compliment)
  if (!primary || complement && complement !== primary || !Array.isArray(row.addtnl_locations)
    || !/^(?:|on[ -]?site|in[ -]?person)$/i.test(normalizeText(row.location_type))) return null
  const additional = row.addtnl_locations.map(location => ({ country: countryName(location?.country ?? location?.primary_country),
    city: normalizeText(location?.city ?? location?.primary_city), state: normalizeText(location?.state ?? location?.primary_state) }))
  if (additional.some(place => !place.country)) return null
  return [{ country: primary, city: normalizeText(row.primary_city), state: normalizeText(row.primary_state) }, ...additional]
}

function buildIndiaJob(row, worksites, checkedAt) {
  const sourceUrl = ownJobUrl(row.url, row.id)
  const description = typeof row.description === 'string' ? plainHTML(row.description) : ''
  if (row.company_name !== company || row.entity_status !== 'Open' || !sourceUrl || !description) return null
  const locations = worksites.map(place => [place.city, place.state, place.country].filter(Boolean).join(', '))
  return { source, company, jobId: String(row.id), requisitionId: row.ref, title: row.title,
    sourceUrl, applyUrl: sourceUrl, location: locations[0], locations, country: 'India', city: worksites[0].city, state: worksites[0].state,
    employmentType: row.employment_type || row.job_type || null, department: row.department || null,
    postingDate: postingDate(row.open_date), closingDate: postingDate(row.close_date), scrapedAt: checkedAt,
    jobDescription: description, sourceDescription: description, sourceDetailComplete: true,
    sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false }
}

export async function runCurrentClevelandCliffs(options = {}) {
  const allowed = new Map()
  const reader = createCurrentNativeReader(options, { source, admitted: [[home, 'html'], [search, 'html']], requestLimit: 110,
    learnedURL: (url, kind) => allowed.get(url) === kind })
  const audit = { source, sourceScopeComplete: false, lifecycleCleanupAllowed: false, matchedInventory: false,
    observedNativeRecords: 0, resolvedForeign: 0, countryCounts: {}, heldIds: [] }
  function read(url, kind) {
    allowed.set(url, kind)
    reader.allow(url, kind)
    return reader.read(url)
  }
  async function fetchPage(offset, state) {
    return readPage((await read(publicPage(offset, state), 'json')).body, offset, state)
  }
  try {
    const root = readPublisher((await reader.read(home)).body, home)
    need(originalLinks(root, home).some(link => link.url === search), 'Original employer Search Jobs link changed')
    const openingSearch = readSearch((await reader.read(search)).body)
    for (const client of openingSearch.programUrls) {
      need((await read(client.url, 'javascript')).sha256 === client.digest, 'Declared public search client digest changed')
    }
    const first = await fetchPage(1)
    const opening = await stateRoster(openingSearch.states, fetchPage)
    const closing = await stateRoster(openingSearch.states, fetchPage)
    const closingSearch = readSearch((await reader.read(search)).body)
    const last = await fetchPage(1)
    audit.observedNativeRecords = new Set([...opening.rows.keys(), ...closing.rows.keys()]).size
    audit.matchedInventory = JSON.stringify(openingSearch) === JSON.stringify(closingSearch)
      && first.totalHits === last.totalHits && first.totalHits === opening.rows.size && first.totalHits === closing.rows.size
      && !opening.duplicates.size && !closing.duplicates.size
      && [...opening.totals].every(([state, total]) => closing.totals.get(state) === total)
      && [...opening.rows.values()].every(row => contains(closing.rows, row))
      && first.queryResult.every(row => contains(opening.rows, row)) && last.queryResult.every(row => contains(closing.rows, row))
    audit.stateTotals = Object.fromEntries(closing.totals)
    const checkedAt = new Date().toISOString()
    const jobs = []
    if (audit.matchedInventory) for (const row of closing.rows.values()) {
      const worksites = places(row)
      if (!worksites) { audit.heldIds.push(row.id); continue }
      const india = worksites.filter(place => place.country === 'India')
      for (const country of new Set(worksites.map(place => place.country))) {
        audit.countryCounts[country] = (audit.countryCounts[country] ?? 0) + 1
      }
      if (!india.length) { audit.resolvedForeign++; continue }
      const job = buildIndiaJob(row, india, checkedAt)
      if (job) jobs.push(job)
      else audit.heldIds.push(row.id)
    }
    Object.assign(audit, reader.stats())
    const listingComplete = audit.matchedInventory && audit.heldIds.length === 0
    const status = listingComplete ? jobs.length ? 'complete-inventory' : 'verified-empty' : 'coverage-gap'
    attachSourceObservationEvidence(jobs, { source, recordKind: 'vacancy-rows', sourceScopeComplete: false,
      observedRecordCount: audit.observedNativeRecords, observedVacancyCount: audit.observedNativeRecords })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return attachInventoryEvidence(jobs, { status, surface: search, firstParty: true, listingComplete,
      pagesFetched: audit.requests, reportedTotal: null, indiaFacetCount: listingComplete ? jobs.length : null, verifiedAt: checkedAt,
      lifecycleCleanupAllowed: false, reason: listingComplete ? 'paired-publisher-state-rosters-reconcile-unfiltered-posting-total-and-country'
        : 'publisher-state-roster-or-native-worksite-unresolved' })
  } catch (error) {
    if (error && typeof error === 'object' && Object.isExtensible(error)) error.nativeCollectionEvidence = { ...audit, ...reader.stats() }
    throw error
  } finally {
    reader.close()
  }
}
