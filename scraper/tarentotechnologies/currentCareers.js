import { parse } from 'acorn'

import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { nativeCountryName, oneNative, requireNative } from '../../scraper-support/shared/nativeJobPosting.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { mapWithConcurrency } from '../../scraper-support/utils/mapWithConcurrency.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

import provider from './provider.js'
import { activeUrl, hasPublicBoardNavigation, kekaBoardContentType, readKekaBinding, readKekaRoster } from './publicKekaBoard.js'

const careersUrl = provider.companyCareerPage
const origin = new URL(careersUrl).origin
const apiUrl = origin + '/api/keka'
const component = 'component---src-pages-careers-tsx'
const componentPath = /^\/component---src-pages-careers-tsx-[a-f0-9]{16,32}\.js$/
const detailUrl = /^https:\/\/tarento\.keka\.com\/careers\/jobdetails\/([1-9]\d*)$/
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const scriptTypes = new Set(['application/javascript', 'text/javascript', 'application/x-javascript', 'text/js'])
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

function careersComponent(html) {
  const doc = readNativeDocument(html)
  const canonical = oneNative(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'Tarento canonical')
  const title = oneNative(activeHead(html).titles, 'Tarento careers title')
  requireNative(canonical.attrs.href === careersUrl && /^Tarento \| Join the T-Crew\b/.test(title)
    && doc.nodes(node => node.tag === 'section' && node.attrs.id === 'info' && /\bopen positions\b/i.test(doc.text(node))).length === 1,
  'Tarento careers identity or openings section changed')
  const mapping = oneNative(doc.nodes(node => node.tag === 'script' && node.attrs.id === 'gatsby-chunk-mapping'), 'Tarento chunk mapping')
  const value = /^\s*window\.___chunkMapping\s*=\s*("(?:\\[\s\S]|[^"\\])*")\s*;?\s*$/.exec(mapping.raw)?.[1]
  const paths = value && JSON.parse(JSON.parse(value))[component]
  requireNative(Array.isArray(paths) && paths.length === 1 && componentPath.test(paths[0]), 'Tarento careers component was not declared')
  return origin + paths[0]
}

function declaresFeed(script) {
  const nodes = [parse(script, { ecmaVersion: 'latest' })]
  while (nodes.length) {
    const node = nodes.pop()
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && !node.callee.computed
      && node.callee.object.name === 'window' && node.callee.property.name === 'fetch'
      && node.arguments[0]?.value === '/api/keka'
      && node.arguments[1]?.properties?.some(property => property.key?.name === 'method' && property.value?.value === 'GET')) return true
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) nodes.push(...value.filter(item => item?.type))
      else if (value?.type) nodes.push(value)
    }
  }
  return false
}

function readRoster(body) {
  const feed = JSON.parse(body)
  const { data, pageNumber, pageSize, totalRecords, nextPage } = feed
  requireNative(feed.status === 200 && feed.succeeded === true && pageNumber === 1
    && Number.isSafeInteger(pageSize) && pageSize > 0 && pageSize <= 250
    && Number.isSafeInteger(totalRecords) && totalRecords >= 0 && Array.isArray(data)
    && data.length === Math.min(totalRecords, pageSize) && Boolean(nextPage) === (totalRecords > pageSize),
  'Tarento published feed pagination changed')

  // The browser renders only rows marked for the careers site. Keep the raw
  // response local and project just the public fields needed for reconciliation.
  const rows = data.filter(row => row?.canListOnCareersSite === true).map(row => ({
    id: row.id,
    title: clean(row.title),
    status: row.status,
    url: clean(row.careerPortalUrl) || null,
    worksites: (Array.isArray(row.jobLocations) ? row.jobLocations : []).map(site => ({
      label: clean(site?.name) || clean(site?.city), city: clean(site?.city),
      state: clean(site?.state), country: nativeCountryName(site?.countryName),
    })),
    description: row.status === 1 && typeof row.description === 'string' ? row.description : null,
    department: clean(row.departmentName) || null,
    experience: clean(row.experience) || null,
    publishedOn: typeof row.publishedOn === 'string' ? row.publishedOn : null,
  })).sort((left, right) => String(left.id).localeCompare(String(right.id)))
  const linked = rows.filter(row => row.url && detailUrl.test(row.url))
  requireNative(rows.every(row => typeof row.id === 'string' && uuid.test(row.id) && row.title && Number.isInteger(row.status))
    && new Set(rows.map(row => row.id)).size === rows.length && new Set(linked.map(row => row.url)).size === linked.length,
  'Tarento public roster contains malformed or duplicate identities')
  return { rows, hasMore: Boolean(nextPage) }
}

function descriptionMatches(doc, description, expected) {
  if (!expected) return false
  const visible = doc.text(description)
  if (visible === expected) return true

  // Keka can render the same qualification as an adjacent duplicate bullet.
  // Ignore it only if removing that one list item yields exact text equality.
  const items = doc.nodes(node => node.tag === 'li', description)
    .filter(node => doc.nodes(child => child.tag === 'li', node).length === 1)
  const omit = (node, item) => ({ ...node,
    children: node.children.filter(child => child !== item)
      .map(child => typeof child === 'string' ? child : omit(child, item)),
  })
  return items.some((item, index) => {
    const text = doc.text(item)
    return index > 0 && text && text === doc.text(items[index - 1])
      && visible.includes(`${text} ${text}`) && doc.text(omit(description, item)) === expected
  })
}

function verifyRole(html, row, id) {
  const doc = readNativeDocument(html)
  const title = oneNative(doc.nodes(node => node.tag === 'h1' && Object.hasOwn(node.attrs, 'title')), 'Keka role heading')
  const ids = doc.nodes(node => Object.hasOwn(node.attrs, 'selectedjobid'))
  const description = oneNative(doc.nodes(node => doc.hasClass(node, 'job-description-container')), 'Keka role description')
  const apply = oneNative(doc.nodes(node => node.tag === 'button' && node.attrs.id === 'apply-job'), 'Keka application control')
  const fields = doc.nodes(node => node.tag === 'span' && doc.hasClass(node, 'text-white')).map(node => doc.text(node))
  requireNative(ids.length > 0 && ids.every(node => node.attrs.selectedjobid === id)
    && doc.text(title) === row.title && clean(title.attrs.title) === row.title
    && fields.includes(row.worksites.map(site => site.label).join(', '))
    && descriptionMatches(doc, description, extractActiveDescription(row.description))
    && doc.text(apply) === 'Apply for this job' && !Object.hasOwn(apply.attrs, 'disabled') && apply.attrs['aria-disabled'] !== 'true',
  'Keka role identity, worksite, description or application disagreed with Tarento')
  return {
    employmentType: fields.find(field => /^(?:Full-Time|Part-Time|Contract|Temporary|Internship)$/i.test(field)) ?? null,
    hasBoardNavigation: hasPublicBoardNavigation(doc),
  }
}

const publisherDate = value => {
  const seconds = /^\d{10}(?:\.\d{1,3})?$/.test(value) ? Number(value) : NaN
  const date = new Date(Math.round(seconds * 1000))
  return Number.isFinite(+date) ? date.toISOString() : null
}

function requirePublisherRolesOnBoard(publisherRows, portalRoles) {
  const byUrl = new Map(portalRoles.map(role => [role.row.url, role]))
  for (const row of publisherRows.filter(row => row.status === 1)) {
    const native = byUrl.get(row.url)
    requireNative(native && native.row.title === row.title && native.date === publisherDate(row.publishedOn)
      && JSON.stringify(native.row.worksites) === JSON.stringify(row.worksites)
      && extractActiveDescription(native.row.description) === extractActiveDescription(row.description),
    'Tarento publisher and public Keka role records disagreed')
  }
}

async function collectKekaBoard(read, opening, results, checkedIds, checkRole, observedAt) {
  const binding = await readKekaBinding(read)
  const roster = readKekaRoster(await read(activeUrl), observedAt)
  requirePublisherRolesOnBoard(opening.rows, roster)
  const india = roster.filter(role => role.india)
  const extra = india.filter(role => !checkedIds.has(role.id))
  const verified = [...results, ...await mapWithConcurrency(extra, 2, checkRole)]
  const closing = readKekaRoster(await read(activeUrl, true), observedAt)
  requireNative(JSON.stringify(closing) === JSON.stringify(roster) && await readKekaBinding(read, true) === binding,
    'Tarento public Keka roster or binding changed during detail verification')
  const jobs = verified.flatMap(result => result.job ? [result.job] : [])
  const held = verified.flatMap(result => result.hold ? [result.hold] : [])
  return { jobs, held, activeCount: roster.length, indiaCount: india.length, complete: !held.length && jobs.length === india.length }
}

export async function runCurrentCareers({ fetchImpl, signal: caller, now = () => new Date().toISOString() } = {}) {
  const deadline = AbortSignal.timeout(120_000)
  const signal = caller ? AbortSignal.any([caller, deadline]) : deadline
  const validateURL = url => requireNative(url === careersUrl || url === apiUrl || detailUrl.test(url) || kekaBoardContentType(url)
    || url.startsWith(origin) && componentPath.test(url.slice(origin.length)), 'Undeclared Tarento read URL')
  const expectedContentType = url => kekaBoardContentType(url)
    ?? (url === apiUrl ? 'application/json' : url.endsWith('.js') ? 'application/javascript' : 'text/html')
  const transport = createHTMLTransport({ validateURL, expectedContentType }, { fetchImpl, signal })
  const read = async (url, fresh = false) => {
    const response = await transport(url, { fresh })
    const headers = new Headers(response.headers)
    await requireNativeHttpResponse({ ...response, headers, body: null }, url, { context: 'Tarento public careers', signal, callerSignal: caller })
    const actualType = headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    const expectedType = expectedContentType(url)
    requireNative(actualType === expectedType || scriptTypes.has(expectedType) && scriptTypes.has(actualType),
      'Unexpected Tarento response type')
    return new TextDecoder('utf-8', { fatal: true }).decode(response.body)
  }

  const publisher = careersComponent(await read(careersUrl))
  requireNative(declaresFeed(await read(publisher)), 'Tarento careers client did not declare the public feed')
  const opening = readRoster(await read(apiUrl))
  const observedAt = now()
  requireNative(Number.isFinite(Date.parse(observedAt)), 'Invalid Tarento observation time')
  const held = []
  const candidates = []
  for (const row of opening.rows) {
    const id = detailUrl.exec(row.url)?.[1]
    const countries = row.worksites.map(site => site.country)
    const hold = reason => held.push({ id: row.id, reason })
    if (row.status !== 1) { hold('native-active-status-unverified'); continue }
    if (!row.worksites.length || row.worksites.some(site => !site.label || !site.country)) { hold('native-worksite-unverified'); continue }
    if (!countries.includes('India')) continue
    if (!id) { hold('native-role-link-unavailable'); continue }
    const date = publisherDate(row.publishedOn)
    if (!date || Date.parse(date) > Date.parse(observedAt)) { hold('native-publication-date-unverified'); continue }
    candidates.push({ row, id, date })
  }

  const checkRole = async ({ row, id, date }) => {
    signal.throwIfAborted()
    let detail
    try {
      detail = verifyRole(await read(row.url), row, id)
    } catch (error) {
      signal.throwIfAborted()
      if (error?.responseUrl === row.url && !error.accessChallenge && [404, 410].includes(error.httpStatus)) {
        return { hold: { id: row.id, jobId: id, reason: 'native-detail-unavailable', httpStatus: error.httpStatus } }
      }
      if (error?.code === 'NATIVE_HTML_SHAPE' && !error?.httpStatus) {
        return { hold: { id: row.id, jobId: id, reason: 'native-detail-unverified' } }
      }
      throw error
    }
    const india = row.worksites.filter(site => site.country === 'India')
    const locations = [...new Set(india.map(site => {
      const parts = [site.city || site.label, site.state, site.country].filter(Boolean)
      return [...new Set(parts)].join(', ')
    }))]
    return { hasBoardNavigation: detail.hasBoardNavigation, job: {
      source: provider.source, company: provider.companyName, jobId: id, nativePostingId: row.id, title: row.title,
      country: 'India', city: india[0].city || india[0].label, location: locations.join(' / '), locations,
      department: row.department, employmentType: detail.employmentType, experienceRequired: row.experience,
      postingDate: date, nativePublishedOn: row.publishedOn,
      sourceUrl: row.url, applyUrl: row.url, link: row.url,
      sourceDescription: row.description, jobDescription: row.description, scrapedAt: observedAt,
      sourceDetailComplete: true, sourceScopeComplete: false, sourceListingComplete: false,
      sourceRemoteStatusUnresolved: true, lifecycleCleanupAllowed: false,
    } }
  }

  const results = await mapWithConcurrency(candidates, 2, checkRole)
  let board, portalGap
  if (results.some(result => result.hasBoardNavigation)) {
    try {
      board = await collectKekaBoard(read, opening, results, new Set(candidates.map(role => role.id)), checkRole, observedAt)
    } catch (error) {
      signal.throwIfAborted()
      portalGap = { reason: String(error?.message ?? 'Tarento Keka board unavailable').slice(0, 260), httpStatus: error?.httpStatus ?? null }
    }
  }

  const closing = readRoster(await read(apiUrl, true))
  requireNative(careersComponent(await read(careersUrl, true)) === publisher && JSON.stringify(closing) === JSON.stringify(opening),
    'Tarento public roster or careers client changed during detail verification')
  const jobs = board?.jobs ?? results.flatMap(result => result.job ? [result.job] : [])
  const complete = board?.complete === true
  if (complete) for (const job of jobs) job.sourceListingComplete = true
  held.push(...results.flatMap(result => result.hold ? [result.hold] : []))
  const activeCards = opening.rows.filter(row => row.status === 1).length
  attachSourceObservationEvidence(jobs, {
    source: provider.source, recordKind: board || activeCards === opening.rows.length ? 'vacancy-rows' : 'mixed', sourceScopeComplete: false,
    observedRecordCount: board?.activeCount ?? opening.rows.length, observedVacancyCount: board?.activeCount ?? activeCards,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source: provider.source, publishedCards: opening.rows.length,
    verifiedIndiaRoles: jobs.length, feedHasMore: opening.hasMore,
    held: board?.held ?? held,
    ...(board ? { portalPostings: board.activeCount, publisherHeld: held } : {}),
    ...(portalGap ? { portalGap } : {}),
    closingRosterMatched: true, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, {
    status: complete ? 'complete-inventory' : 'coverage-gap',
    surface: board ? activeUrl : apiUrl, firstParty: true, listingComplete: complete,
    lifecycleCleanupAllowed: false, pagesFetched: 2, verifiedAt: observedAt,
    reportedTotal: board?.activeCount ?? null, indiaFacetCount: complete ? board.indiaCount : null,
    reason: complete ? 'The public Keka board and all India role details reconciled through Tarento’s published role navigation.'
      : 'Tarento’s verified role records remain available with incomplete public board coverage.',
  })
}
