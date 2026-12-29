import { parse } from 'acorn'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const SOURCE = 'teleperformance'
export const COMPANY = 'Teleperformance'
export const INDIA_CAREERS_URL = 'https://www.tp.com/en-in/locations/india/careers/'
const ORIGIN = new URL(INDIA_CAREERS_URL).origin
const CLIENT_PATH = '/scripts/modules/careersFilter.js'
const CLIENT_SHA256 = 'd8535d9025ef332ab201e69db90abaec6f21fa928a5ae081e3453d4750506399'
const API_PATH = '/Umbraco/Api/Careers/GetCareersBase'
const WORKDAY_ORIGIN = 'https://onetp.wd1.myworkdayjobs.com'
const PAGE_SIZE = 6
const hold = message => firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', sourceScopeComplete: false })
const requireScope = (ok, message) => { if (!ok) throw hold(message) }

function nativeUrl(value, base) {
  return typeof value === 'string' && URL.canParse(value, base) ? new URL(value, base) : null
}

function isCareersClient(url) {
  const target = nativeUrl(url, INDIA_CAREERS_URL)
  return target?.origin === ORIGIN && target.pathname === CLIENT_PATH && !target.hash
    && !target.username && !target.password && target.searchParams.size === 1
    && /^[A-Za-z0-9_-]{12,80}$/.test(target.searchParams.get('v') ?? '')
}

function readFilterArguments(source) {
  let statements
  try {
    statements = parse(source, { ecmaVersion: 'latest' }).body
  } catch {
    throw hold('The current India Careers filter initializer could not be verified')
  }
  const [statement] = statements
  const listener = statement?.expression
  const [event, handler] = listener?.arguments ?? []
  const declarations = handler?.body?.body?.[0]?.declarations
  const initializer = declarations?.[0]?.init
  requireScope(statements.length === 1 && listener?.type === 'CallExpression'
    && listener.callee.type === 'MemberExpression' && !listener.callee.computed
    && listener.callee.object.name === 'document' && listener.callee.property.name === 'addEventListener'
    && listener.arguments.length === 2 && event?.type === 'Literal' && event.value === 'DOMContentLoaded'
    && handler?.type === 'FunctionExpression' && handler.body.body.length === 1
    && declarations?.length === 1 && initializer?.type === 'NewExpression'
    && initializer.callee.name === 'careersFilter' && initializer.arguments.length === 15,
  'The current India Careers filter initializer changed its public contract')
  return initializer.arguments
}

function readPublisher(page) {
  const { titles } = activeHead(page.body)
  const document = readNativeDocument(page.body)
  if (titles.some(title => /^(?:access denied|just a moment|request blocked|verify you are human)\b/i.test(title))
    || document.nodes(node => node.tag === 'form' && node.attrs.id === 'challenge-form').length > 0) {
    throw firstPartyFailure(SOURCE, 'The current India Careers page returned an access challenge', {
      failureKind: 'blocked_or_access_denied', upstreamOutage: true, accessChallenge: true,
      status: page.status, httpStatus: page.status, requestedUrl: page.url, responseUrl: page.url, sourceScopeComplete: false,
    })
  }
  const initiators = document.nodes(node => node.tag === 'script' && !node.attrs.src
    && (!node.attrs.type || node.attrs.type === 'text/javascript')
    && /\bnew\s+careersFilter\s*\(/.test(node.raw ?? ''))
  const scripts = document.nodes(node => node.tag === 'script' && isCareersClient(node.attrs.src))
  requireScope(titles.length === 1 && titles[0] === 'Jobs in TP India | TP in India'
    && initiators.length === 1 && scripts.length === 1,
  'The registered India Careers page no longer declares the reviewed vacancy filter')
  const args = readFilterArguments(initiators[0].raw)
  const instance = args[0].value
  const node = args[1].value
  requireScope(/^\d{1,12}$/.test(instance ?? '') && node === '1780'
    && args[12].value === 'False' && args[13].value === 'TELEPERFORMANCE',
  'The public filter no longer identifies the reviewed anonymous Teleperformance vacancy population')
  const roots = document.nodes(element => element.attrs.id === 'careersFilter-' + instance)
  const culture = document.nodes(element => element.tag === 'input' && element.attrs.id === 'cultureWebSite')
  requireScope(roots.length === 1 && culture.length === 1 && culture[0].attrs.value === 'en-in',
    'The India filter instance or publisher culture changed')
  const countries = document.nodes(element => document.hasClass(element, 'careersFilter__countryFilter'), roots[0])
  requireScope(countries.length === 1 && countries[0].attrs['data-name'] === 'India' && document.text(countries[0]) === 'India'
    && !document.nodes(element => document.hasClass(element, 'careersType')).length
    && !document.nodes(element => element.attrs.id === 'hdnLogged' && element.attrs.value === 'True', roots[0]).length,
  'The public filter no longer supplies the observed anonymous India query context')
  return { clientUrl: new URL(scripts[0].attrs.src, page.url).href, node, culture: culture[0].attrs.value, country: 'India' }
}

function inventoryUrl(profile, page, accumulated) {
  const url = new URL(API_PATH, ORIGIN)
  url.search = new URLSearchParams({ node: profile.node, country: profile.country, culture: profile.culture,
    pageSize: PAGE_SIZE, page, ...(accumulated ? { accumulated: 'true' } : {}) }).toString()
  return url.href
}

export function readTeleperformanceIndiaPage(body, page, accumulated, expectedTotal) {
  let data
  try {
    data = JSON.parse(body)
  } catch {
    throw hold('The original India vacancy reply is not the declared JSON model')
  }
  const total = data?.totalRegistros
  requireScope(Number.isSafeInteger(total) && total >= 0
    && (expectedTotal === undefined || total === expectedTotal) && data.countFirst === total
    && data.paginaAtual === page && data.registrosPorPagina === PAGE_SIZE && Array.isArray(data.resultado),
  'The reported India vacancy total or page contract changed')
  const expected = Math.max(0, Math.min(accumulated ? total : PAGE_SIZE, total - (accumulated ? 0 : page * PAGE_SIZE)))
  requireScope(data.resultado.length === expected && data.resultado.every(row => row && typeof row === 'object'
    && row.country === 'India' && typeof row.source === 'string' && typeof row.url === 'string'),
  'The selected India vacancy reply does not cover its stated records')
  return { total, rows: data.resultado }
}

const recordFingerprint = row => JSON.stringify([
  row.source, row.url, row.title, row.location, row.country, row.date, row.description, row.opportunityType,
  row.category, row.language, row.workFromHome, row.nodeId, row.externalId,
])
const sameCohort = (left, right) => left.length === right.length
  && JSON.stringify(left.map(recordFingerprint).sort()) === JSON.stringify(right.map(recordFingerprint).sort())

function workdayRecord(row) {
  const role = nativeUrl(row.url)
  if (role?.origin !== WORKDAY_ORIGIN || role.search || role.hash || role.username || role.password) return null
  const requisition = role.pathname.match(/^\/Teleperformance\/job\/[^/]+\/[^/]+_(REQ-\d{4}-\d+(?:-\d+)?)$/)?.[1]
  return requisition ? { role, requisition } : null
}

const normalizeText = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''

function postingDay(value, observedAt) {
  const day = typeof value === 'string' ? value.match(/^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}/)?.[1] : null
  const epoch = Date.parse(day)
  if (!Number.isFinite(epoch) || new Date(epoch).toISOString().slice(0, 10) !== day || day > observedAt.slice(0, 10)) return null
  return day
}

function qualifyRoster(rows, observedAt) {
  const jobs = []
  const holds = {}
  const workdayIds = new Map()
  const recordHold = reason => { holds[reason] = (holds[reason] ?? 0) + 1 }
  for (const row of rows.filter(record => record.source === 'Workday')) {
    const record = workdayRecord(row)
    if (record) workdayIds.set(record.requisition, (workdayIds.get(record.requisition) ?? 0) + 1)
  }
  for (const row of rows) {
    if (row.source !== 'Workday') { recordHold('legacy-or-unverified-publisher'); continue }
    const record = workdayRecord(row)
    if (!record || workdayIds.get(record.requisition) !== 1) { recordHold('unverified-or-duplicate-requisition'); continue }
    const title = normalizeText(row.title)
    const location = normalizeText(row.location)
    const postingDate = postingDay(row.date, observedAt)
    if (!title || !location || !postingDate) { recordHold('missing-role-worksite-or-published-date'); continue }
    let description
    try {
      description = extractActiveDescription(row.description)
    } catch {
      recordHold('unreadable-published-role-criteria')
      continue
    }
    if (!description) { recordHold('missing-published-role-criteria'); continue }
    const id = record.requisition
    const sourceUrl = record.role.href
    jobs.push({
      source: SOURCE, company: COMPANY, title, sourceJobId: id, jobId: id, requisitionId: id, country: row.country, location,
      companyCareerPage: INDIA_CAREERS_URL, companyDomain: 'tp.com', atsPlatform: 'teleperformance-first-party-workday-feed',
      sourceUrl, applyUrl: sourceUrl, link: sourceUrl, sourceDescription: description, jobDescription: description, postingDate,
      department: normalizeText(row.category) || null, employmentType: normalizeText(row.opportunityType) || null,
      nativeWorkFromHome: typeof row.workFromHome === 'boolean' ? row.workFromHome : null,
      sourceNativeCountry: row.country, sourceNativeWorksite: location, sourceDetailComplete: true, sourceActive: true,
      sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false, scrapedAt: observedAt,
    })
  }
  return { jobs, holds }
}

export async function runCurrentTeleperformance(options = {}) {
  const reader = createCurrentNativeReader(options, { source: SOURCE, admitted: [[INDIA_CAREERS_URL, 'html']],
    requestLimit: 6,
    learnedURL: (url, kind) => kind === 'javascript' && isCareersClient(url)
      || kind === 'json' && new URL(url).origin === ORIGIN && new URL(url).pathname === API_PATH,
  })
  const audit = () => ({ source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    originalResponses: reader.stats().receipts.map(({ requestedUrl, finalUrl, status, bytes, sha256 }) =>
      ({ url: requestedUrl, finalUrl, status, bytes, sha256 })) })
  let inventoryReads = 0
  try {
    const profile = readPublisher(await reader.read(INDIA_CAREERS_URL))
    reader.allow(profile.clientUrl, 'javascript')
    requireScope((await reader.read(profile.clientUrl)).sha256 === CLIENT_SHA256,
      'The exact public vacancy filter changed and its anonymous inventory contract needs verification')
    const readPage = async (page, accumulated = false, total) => {
      const url = inventoryUrl(profile, page, accumulated)
      reader.allow(url, 'json')
      inventoryReads += 1
      return readTeleperformanceIndiaPage((await reader.read(url)).body, page, accumulated, total)
    }
    const first = await readPage(0)
    const lastPage = Math.max(0, Math.ceil(first.total / PAGE_SIZE) - 1)
    let opening = first
    if (lastPage > 0) {
      const last = await readPage(lastPage, false, first.total)
      opening = await readPage(lastPage, true, first.total)
      requireScope(sameCohort(first.rows, opening.rows.slice(0, PAGE_SIZE))
        && sameCohort(last.rows, opening.rows.slice(lastPage * PAGE_SIZE)),
      'The exact first and last India pages disagree with the accumulated public view')
    }
    const closing = await readPage(lastPage, lastPage > 0, first.total)
    requireScope(sameCohort(opening.rows, closing.rows), 'The published India vacancy roster changed during verification')
    const observedAt = new Date(options.now?.() ?? Date.now()).toISOString()
    const { jobs, holds } = qualifyRoster(closing.rows, observedAt)
    attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'mixed', observedRecordCount: first.total,
      observedVacancyCount: jobs.length, sourceScopeComplete: false })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      ...jobs.nativeCollectionEvidence, ...audit(), observedIndiaFeedRows: first.total,
      configuredIndiaRosterReconciled: true, returnedIndiaJobs: jobs.length, holds, pageSize: PAGE_SIZE, finalPage: lastPage,
    } })
    reader.check()
    const complete = jobs.length === first.total
    return attachInventoryEvidence(jobs, {
      status: !complete ? 'coverage-gap' : !first.total ? 'verified-empty' : 'complete-inventory',
      surface: INDIA_CAREERS_URL, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
      pagesFetched: inventoryReads, indiaFacetCount: complete ? first.total : null, verifiedAt: observedAt,
      reason: complete ? 'teleperformance-public-india-roster-reconciled' : 'teleperformance-public-india-roster-with-record-holds',
    })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', { configurable: true, value: audit() })
    }
    throw error
  } finally {
    reader.close()
  }
}
