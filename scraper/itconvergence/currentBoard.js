import { isDeepStrictEqual } from 'node:util'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { countryName } from '../../scraper-support/native-sources/jobPostingData.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const CAREERS = 'https://www.itconvergence.com/careers/'
export const BOARD = 'https://itconvergence.my.salesforce-sites.com/careers/'
const origin = new URL(BOARD).origin
const source = 'itconvergence'
const company = 'IT Convergence'
const detailPath = '/careers/ts2__JobDetails'
const applyPath = '/careers/ts2__Register'
const boardTitle = 'Build a Career with IT Convergence'
const headings = ['Job Title', 'Department', 'Organizational competency', 'Location (Country)', 'Location (City/State)']
const employerCareerLink = /^https?:\/\/www\.itconvergence\.com\/careers\/?$/i

const elementChildren = node => node.children.filter(child => typeof child !== 'string')
const gap = message => firstPartyFailure(source, message, {
  failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})
const check = (condition, message) => { if (!condition) throw gap(message) }

function publicRoleURL(value, pathname) {
  if (typeof value !== 'string' || !value || !URL.canParse(value, BOARD)) return null
  const url = new URL(value, BOARD)
  const id = url.searchParams.get('jobId')
  if (url.origin !== origin || url.pathname !== pathname || url.username || url.password || url.hash ||
    url.searchParams.size !== 2 || !/^[A-Za-z0-9]{18}$/.test(id ?? '') || url.searchParams.get('tSource') !== '') return null
  return { id, url: url.href }
}

function verifyCorporatePublisher(html) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const organizations = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .flatMap(node => {
      const value = JSON.parse(node.raw)
      return Array.isArray(value?.['@graph']) ? value['@graph'] : [value]
    }).filter(record => record?.['@type'] === 'Organization')
  check(isDeepStrictEqual(activeHead(html).titles, ['Careers - IT Convergence']) && isDeepStrictEqual(canonical, [CAREERS]) &&
    organizations.length === 1 && organizations[0].name === company && organizations[0].url === 'https://www.itconvergence.com/',
  'The corporate careers publisher identity changed.')
}

function employerBoard(html) {
  const doc = readNativeDocument(html, { sourceRanges: true })
  const reciprocal = doc.nodes(node => node.tag === 'a' && doc.text(node) === 'Careers' &&
    employerCareerLink.test(node.attrs.href ?? ''))
  check(isDeepStrictEqual(activeHead(html).titles, [boardTitle]) && reciprocal.length > 0 &&
    !doc.nodes(node => node.tag === 'base').length, 'The vendor board no longer identifies IT Convergence.')
  return doc
}

function readRoster(html) {
  const doc = employerBoard(html)
  const table = doc.nodes(node => node.tag === 'table' && doc.hasClass(node, 'atsSearchResultsTable'))
  const count = doc.nodes(node => node.attrs.id === 'atsSearchResultsText')
  check(table.length === 1 && count.length === 1, 'The public vacancy table or count is missing.')
  const total = /^(\d+) job\(s\) found$/i.exec(doc.text(count[0]))?.[1]
  const columns = doc.nodes(node => node.tag === 'th', table[0]).map(node => doc.text(node))
  const bodies = elementChildren(table[0]).filter(node => node.tag === 'tbody')
  check(total !== undefined && Number(total) <= 100 && isDeepStrictEqual(columns, headings) && bodies.length === 1,
    'The public vacancy table structure changed.')
  const rows = elementChildren(bodies[0]).filter(node => node.tag === 'tr').map(row => {
    const cells = elementChildren(row).filter(node => node.tag === 'td')
    check(cells.length === headings.length, 'A vacancy row has incomplete fields.')
    const [title, department, competency, nativeCountry, city] = cells.map(node => doc.text(node))
    const links = doc.nodes(node => node.tag === 'a' && doc.text(node) === title, cells[0])
    const target = links.length === 1 && publicRoleURL(links[0].attrs.href, detailPath)
    check(target && title && nativeCountry, 'A vacancy row has an unqualified job identity or worksite.')
    return { ...target, title, department, competency, nativeCountry, country: countryName(nativeCountry), city }
  })
  check(rows.length === Number(total) && new Set(rows.map(row => row.id)).size === rows.length,
    'The visible vacancy rows do not reconcile with the published count.')
  return rows
}

function readRole(html, row) {
  const doc = employerBoard(html)
  const table = doc.nodes(node => node.tag === 'table' && doc.hasClass(node, 'atsJobDetailsTable'))
  check(table.length === 1, 'The public role details table is missing.')
  const fields = new Map()
  for (const line of doc.nodes(node => node.tag === 'tr', table[0])) {
    const cells = elementChildren(line)
    if (cells.length !== 2 || !doc.hasClass(cells[0], 'atsJobDetailsTdLeft') ||
      !doc.hasClass(cells[1], 'atsJobDetailsTdRight')) continue
    const label = doc.text(cells[0]).replace(/:\s*$/, '')
    check(!fields.has(label), 'The public role repeats a detail field.')
    fields.set(label, doc.text(cells[1]))
  }
  for (const [index, value] of [row.title, row.department, row.competency, row.nativeCountry, row.city].entries()) {
    check(fields.get(headings[index]) === value, 'The public role details disagree with the listing.')
  }
  const body = doc.nodes(node => node.tag === 'td' && doc.hasClass(node, 'atsJobDetailsTdTwoColumn'), table[0])
  const description = body.length === 1 ? extractActiveDescription(html.slice(body[0].sourceStart, body[0].sourceEnd)) : null
  const controls = doc.nodes(node => node.tag === 'a' && doc.text(node) === `Apply for the ${row.title} position`)
  const apply = controls.length === 1 && publicRoleURL(controls[0].attrs.href, applyPath)
  check(description && apply?.id === row.id, 'The public role description or its application link is unavailable.')
  return { description, applyUrl: apply.url }
}

export async function runCurrentBoard(options = {}) {
  const maxJobs = options.maxJobs ?? Infinity
  check(maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0, 'The output limit is invalid.')
  const reader = createCurrentNativeReader(options, { source, admitted: [[CAREERS, 'html'], [BOARD, 'html']],
    learnedURL: (url, kind) => kind === 'html' && Boolean(publicRoleURL(url, detailPath)), requestLimit: 204 })
  try {
    async function snapshot() {
      verifyCorporatePublisher((await reader.read(CAREERS)).body)
      return readRoster((await reader.read(BOARD)).body)
    }
    const opening = await snapshot(), india = opening.filter(row => row.country === 'India')
    const openingDetails = new Map(), holds = opening.filter(row => !row.country).map(row => ({ id: row.id, reason: 'unverified-country' }))
    async function getDetail(row) {
      try {
        reader.allow(row.url, 'html')
        return readRole((await reader.read(row.url)).body, row)
      } catch (error) {
        reader.check()
        if (error.failureKind !== 'coverage_gap' && ![404, 410].includes(error.httpStatus)) throw error
        holds.push({ id: row.id, reason: error.message })
        return null
      }
    }
    for (const row of india) openingDetails.set(row.id, await getDetail(row))
    check(isDeepStrictEqual(opening, await snapshot()), 'The full vacancy roster changed during collection.')

    const eligible = []
    const observedAt = new Date(typeof options.now === 'function' ? options.now() : options.now ?? Date.now()).toISOString()
    for (const row of india) {
      const detail = await getDetail(row)
      if (!detail || !openingDetails.get(row.id)) continue
      if (!isDeepStrictEqual(detail, openingDetails.get(row.id))) {
        holds.push({ id: row.id, reason: 'role-details-changed' })
        continue
      }
      const location = [row.city, row.country].filter(Boolean).join(', ')
      eligible.push({
        source, company, companyDomain: 'itconvergence.com', companyCareerPage: CAREERS, atsPlatform: 'salesforce-sites',
        title: row.title, jobId: row.id, requisitionId: null, country: row.country, city: row.city || null, location,
        locations: [location], department: row.department || null, nativeCompetency: row.competency || null,
        sourceUrl: row.url, applyUrl: detail.applyUrl, link: row.url,
        jobDescription: detail.description, sourceDescription: detail.description, postingDate: null, closingDate: null,
        nativeDateUnknown: true, sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
        scrapedAt: observedAt,
      })
    }
    const jobs = eligible.slice(0, maxJobs)
    const complete = !holds.length && jobs.length === eligible.length
    for (const job of jobs) job.sourceListingComplete = complete
    const reads = reader.stats().requests
    const audit = { configuredPublicCount: opening.length, verifiedIndiaCount: eligible.length, holds, reads,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false }
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit })
    if (options.onAudit) await options.onAudit(structuredClone(audit))
    reader.check()
    return attachInventoryEvidence(jobs, {
      status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
      surface: BOARD, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: reads,
      reportedTotal: complete ? (jobs.length ? opening.length : 0) : null,
      indiaFacetCount: complete ? jobs.length : null, verifiedAt: observedAt,
      reason: complete ? 'The reciprocal careers board, full roster and India role details reconciled.'
        : 'The careers board has unresolved or capped results.',
    })
  } finally {
    reader.close()
  }
}
