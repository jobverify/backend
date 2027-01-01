import { isDeepStrictEqual } from 'node:util'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence, readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const portal = 'https://www.tnprivatejobs.tn.gov.in'
const employerId = '2200901212200590'
const source = 'kathirsudhirautomation'
const company = 'Kathir Sudhir Automation'
const companyDomain = 'kathirsudhirautomation.com'
const employer = 'KATHIR SUDHIR AUTOMATION SOLUTIONS'
export const EMPLOYER_ROSTER = portal + '/Home/jobsdetails_page/company/' + employerId
export const EMPLOYER_PROFILE = portal + '/candidate/Home/employer_profile_single/' + employerId
const rolePrefix = portal + '/candidate/Home/ca_jobfair_single/'
const domainLabels = new Set([companyDomain, 'www.' + companyDomain])
const indiaDayEndOffset = 18.5 * 3600000
const require = (ok, message) => { if (!ok) throw Error('Kathir Sudhir state job portal: ' + message) }
const only = (items, label) => { require(items.length === 1, 'Missing or ambiguous ' + label); return items[0] }

const cardDates = /^Posted Date\s*:\s*(\d{2}-\d{2}-\d{4})\s*\|\s*Open Until\s*:\s*(\d{2}-\d{2}-\d{4})$/
const dateLabel = value => {
  const [day, month, year] = value.split('-')
  const iso = year + '-' + month + '-' + day
  const date = new Date(iso + 'T00:00:00.000Z')
  require(Number.isFinite(+date) && date.toISOString().slice(0, 10) === iso, 'Invalid published calendar date')
  return iso
}

function portalDocument(html) {
  const doc = readNativeDocument(html)
  require(isDeepStrictEqual(activeHead(html).titles, ['Online Job Portal']) &&
    doc.nodes(node => node.tag === 'p' && doc.text(node).startsWith('Department Of Employment And Training, Old Alandur Road')).length === 1,
  'The public government publisher changed')
  return doc
}

function verifyEmployer(html) {
  const doc = portalDocument(html)
  require(doc.nodes(node => /^h[1-3]$/.test(node.tag) && doc.text(node) === employer).length >= 1,
    'The government employer registration changed')
  const website = only(doc.nodes(node => node.tag === 'a' && domainLabels.has(doc.text(node).toLowerCase())), 'registered employer website')
  const href = String(website.attrs.href ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/$/, '').toLowerCase()
  require(domainLabels.has(href), 'The registration no longer identifies the company website')
}

function readRoster(html, offset) {
  const doc = portalDocument(html)
  require(doc.nodes(node => /^h[1-3]$/.test(node.tag) && doc.text(node) === 'Job Posted By ' + employer + ' Jobs').length === 1,
    'The employer vacancy listing changed identity')
  const display = /^(?:Showing Results) (\d+) to (\d+) of (\d+) Entries$/
  const summary = only(doc.nodes(node => ['p', 'div', 'span'].includes(node.tag) && display.test(doc.text(node)) &&
    !node.children.some(child => typeof child !== 'string' && display.test(doc.text(child)))), 'native vacancy count')
  const [, start, end, total] = doc.text(summary).match(display).map(Number)
  require(start === offset + 1 && end >= start && end <= total && total <= 100, 'The published vacancy range does not reconcile')

  const parents = new Map()
  const walk = (node, parent) => {
    parents.set(node, parent)
    for (const child of node.children) if (typeof child !== 'string' && !child.inert) walk(child, node)
  }
  walk(only(doc.nodes(node => node.tag === 'root'), 'document root'), null)
  const links = doc.nodes(node => node.tag === 'a' && node.attrs.href?.startsWith(rolePrefix) && parents.get(node)?.tag === 'h4')
  require(links.length === end - start + 1, 'The role cards do not match the native count')

  const rows = links.map(link => {
    const url = link.attrs.href
    const id = url.slice(rolePrefix.length)
    require(/^\d{17}$/.test(id), 'Invalid native job identity')
    let parent = parents.get(link)
    while (parent && !(doc.nodes(node => doc.hasClass(node, 'companyName') && cardDates.test(doc.text(node)), parent).length === 1 &&
      doc.nodes(node => node.tag === 'span' && /\|\s*(?:Chennai|Namakkal)\s*\|/.test(doc.text(node)), parent).length === 1)) parent = parents.get(parent)
    require(parent && doc.nodes(node => node.tag === 'a' && node.attrs.href === EMPLOYER_ROSTER && doc.text(node) === employer, parent).length === 1 &&
      doc.nodes(node => links.includes(node), parent).length === 1, 'A role card lacks a bound employer and worksite')
    const dates = only(doc.nodes(node => doc.hasClass(node, 'companyName') && cardDates.test(doc.text(node)), parent), 'role publication labels')
    const [, posted, closes] = cardDates.exec(doc.text(dates))
    const location = only(doc.nodes(node => node.tag === 'span' && /\|\s*(?:Chennai|Namakkal)\s*\|/.test(doc.text(node)), parent), 'role location')
    const city = /\|\s*(Chennai|Namakkal)\s*\|/.exec(doc.text(location))[1]
    const postingDate = dateLabel(posted)
    const closingDay = dateLabel(closes)
    require(doc.text(link) && postingDate <= closingDay, 'The role title or publication chronology changed')
    return { id, url, title: doc.text(link), city, postingDate, closingDay }
  })
  const next = end < total ? EMPLOYER_ROSTER + '/' + end : null
  const continuations = doc.nodes(node => node.tag === 'a' && node.attrs.href === next)
  require(!next || continuations.length > 0, 'The next public roster page was not declared')
  return { rows, total, next, end }
}

function readRole(html, row, rosterTotal, scrapedAt) {
  const doc = portalDocument(html)
  const header = only(doc.nodes(node => doc.hasClass(node, 'jobinfo')), 'native role header')
  const title = only(doc.nodes(node => node.tag === 'h2', header), 'role title')
  require(doc.text(title) === row.title &&
    doc.nodes(node => node.tag === 'a' && node.attrs.href === EMPLOYER_PROFILE && doc.text(node) === employer, header).length === 1 &&
    doc.nodes(node => node.tag === 'a' && node.attrs.href === EMPLOYER_ROSTER && doc.text(node) === 'Posted Jobs Count : ' + rosterTotal, header).length === 1,
  'The detail title or employer disagrees with the roster')
  only(doc.nodes(node => doc.hasClass(node, 'location') && doc.text(node).split('|').at(-1).trim() === row.city, header), 'published city')
  const deadline = only(doc.nodes(node => doc.hasClass(node, 'ptext') && /^Open Until\s*:/.test(doc.text(node)), header), 'role closing day')
  const date = /^Open Until\s*:\s*(\d{2}-\d{2}-\d{4})$/.exec(doc.text(deadline))?.[1]
  require(date && dateLabel(date) === row.closingDay, 'The role closing day changed')
  const descriptions = doc.nodes(node => doc.hasClass(node, 'job-header') && doc.text(node).startsWith('Description '))
  const description = doc.text(only(descriptions, 'authored role description')).replace(/^Description\s+/, '').trim()
  require(description.length >= 100 && doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'applybuttoon') &&
    doc.text(node) === 'Apply Job' && node.attrs.onclick === 'jobapplylogin()').length === 1, 'The role description or application entry is unavailable')

  const locationText = row.city + ', Tamil Nadu, India'
  const closingDate = new Date(Date.parse(row.closingDay) + indiaDayEndOffset).toISOString()
  return { source, company, companyDomain, title: row.title, jobId: row.id, country: 'India', city: row.city, state: 'Tamil Nadu',
    location: locationText, locations: [locationText], sourceUrl: row.url, applyUrl: row.url, link: row.url, jobDescription: description,
    sourceDescription: description, nativeEmployerDisplayName: employer, postingDate: row.postingDate, nativePublicationDate: row.postingDate,
    nativeClosingDate: row.closingDay, closingDate, sourceClosingDateIsExact: true, scrapedAt,
    sourceDetailComplete: true, nativeApplicationRequiresLogin: true,
    sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false }
}

export async function collectStateJobPortal({ fetchImpl = globalThis.fetch, signal, now = new Date().toISOString() } = {}) {
  const clock = Date.parse(now)
  require(Number.isFinite(clock), 'Invalid collection clock')
  const deadline = AbortSignal.any([AbortSignal.timeout(45000), ...(signal ? [signal] : [])])
  let pagesFetched = 0
  async function get(url) {
    const packet = await boundedDeclaredPublicGet(url, { signal: deadline, timeoutMs: 12500, fetchImpl: async (request, options) => {
      const response = await fetchImpl(request, { ...options, credentials: 'omit' })
      await requireNativeHttpResponse(response, request, { context: 'Kathir Sudhir state jobs', signal: options.signal, callerSignal: signal ?? null })
      return response
    } })
    require(/^text\/html(?:;|$)/i.test(packet.headers['content-type'] ?? ''), 'Unexpected public response media type')
    pagesFetched++
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64'))
  }
  async function roster() {
    const rows = []
    let next = EMPLOYER_ROSTER, total
    while (next) {
      const result = readRoster(await get(next), rows.length)
      require(total === undefined || total === result.total, 'The native roster count changed')
      rows.push(...result.rows)
      total = result.total
      next = result.next
    }
    require(rows.length === total && new Set(rows.map(row => row.id)).size === total, 'Duplicate or missing public vacancy IDs')
    return rows
  }
  verifyEmployer(await get(EMPLOYER_PROFILE))
  const opening = await roster()
  const active = opening.filter(row => Date.parse(row.closingDay) + indiaDayEndOffset > clock)
  const jobs = []
  for (const row of active) jobs.push(readRole(await get(row.url), row, opening.length, now))
  require(isDeepStrictEqual(opening, await roster()), 'The government roster changed during collection')
  verifyEmployer(await get(EMPLOYER_PROFILE))
  signal?.throwIfAborted()
  return { jobs, proof: { verifiedAt: now, employerProfile: EMPLOYER_PROFILE, employerRoster: EMPLOYER_ROSTER, pagesFetched,
    advertisedPostings: opening.length, currentIndiaPostings: jobs.length, endedPostings: opening.length - active.length, closingRosterMatched: true } }
}

export function withStateJobPortalEvidence(baseline, result, maxJobs) {
  const { proof } = result
  const jobs = maxJobs == null ? result.jobs : result.jobs.slice(0, maxJobs)
  const observations = readSourceObservationEvidence(baseline, source)
  if (observations) attachSourceObservationEvidence(jobs, observations)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    ...baseline.nativeCollectionEvidence, source, stateJobPortal: proof,
    sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: EMPLOYER_ROSTER, firstParty: true, listingComplete: false,
    pagesFetched: proof.pagesFetched + (readInventoryEvidence(baseline)?.pagesFetched ?? 0),
    verifiedAt: proof.verifiedAt, lifecycleCleanupAllowed: false,
    reason: 'The state employer roster and active role details reconciled. The company careers programme has unqualified role records.' })
}
