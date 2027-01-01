import { createHash } from 'node:crypto'

import { activeIframeSources, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { RYSUN_LABS_CATALOG as catalog } from './catalog.js'

const homepage = catalog.homepageUrl
const board = catalog.companyCareerPage
const contact = new URL('contact-us/', homepage).href
const application = new URL('apply-form/', board).href
const clientUrl = new URL('wp-content/themes/rysun-theme/assets/js/custom.js', homepage).href
// This published client searches the existing HTML cards without fetching further jobs.
const reviewedClient = 'ee6de14f88df6a7412d8d90322606e46418ee3fccbdcc624c04d0e9497cdd515'
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')

function requireSource(value, message) {
  if (!value) throw new Error('Rysun Labs current openings: ' + message)
}

function one(nodes, label) {
  requireSource(nodes.length === 1, 'expected one ' + label)
  return nodes[0]
}

function requireCanonical(document, url) {
  const canonical = one(document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'canonical link')
  requireSource(canonical.attrs.href === url, 'canonical link changed')
}

function officeCities(html) {
  const document = readNativeDocument(html)
  requireCanonical(document, contact)
  const region = one(document.nodes(node => node.attrs.id === 'india-address'), 'India office section')
  const offices = document.text(region)
  requireSource(offices.startsWith('Rysun Labs Pvt Ltd India '), 'India office employer changed')
  const matches = offices.matchAll(/,\s*([a-z][a-z .'-]{1,39})\s+\d{6},\s*[a-z ]+,\s*India\b/gi)
  return new Set([...matches].map(([, city]) => city.trim()))
}

function dateOnly(value) {
  const match = /^(\d{2})-([A-Z][a-z]{2})-(\d{4})$/.exec(value)
  const month = match && months.indexOf(match[2]) + 1
  requireSource(month, 'invalid job posting date')
  const date = [match[3], String(month).padStart(2, '0'), match[1]].join('-')
  const timestamp = new Date(date + 'T00:00:00Z')
  requireSource(!Number.isNaN(+timestamp) && timestamp.toISOString().startsWith(date), 'invalid job posting day')
  return date
}

function readRoster(html, indiaCities) {
  const document = readNativeDocument(html, { sourceRanges: true })
  const byClass = (root, className) => document.nodes(node => document.hasClass(node, className), root)
  const field = (root, className) => document.text(one(byClass(root, className), className))
  requireCanonical(document, board)
  requireSource(document.nodes(node => node.tag === 'a' && node.attrs.href === contact + '#india-address'
    && document.text(node) === 'India').length, 'India office link changed')
  requireSource(activeIframeSources(html).length === 0, 'unreviewed embedded recruitment surface')
  const section = one(byClass(undefined, 'job-listing-main-section'), 'job listing section')
  const list = one(byClass(section, 'jobs-list'), 'job list')
  const filter = one(document.nodes(node => node.tag === 'select' && node.attrs.id === 'joblocation', section), 'worksite filter')
  const filterLocations = new Set(document.nodes(node => node.tag === 'option' && node.attrs.value, filter).map(node => node.attrs.value))
  const blocks = byClass(list, 'listing-block')
  requireSource(byClass(section, 'accordion-job-listing').length === blocks.length
    && byClass(section, 'accordion-collapse').length === blocks.length, 'job cards or panels are outside the roster')

  const readForm = root => {
    const form = one(document.nodes(node => node.tag === 'form' && document.hasClass(node, 'career-form'), root), 'role application form')
    const hidden = name => one(document.nodes(node => node.tag === 'input' && node.attrs.type === 'hidden'
      && node.attrs.name === name, form), name).attrs.value
    requireSource(form.attrs.method?.toLowerCase() === 'post' && form.attrs.action === application
      && !Object.hasOwn(form.attrs, 'onsubmit'), 'role application action changed')
    const button = one(document.nodes(node => node.tag === 'input' && node.attrs.type === 'submit', form), 'role application button')
    requireSource(button.attrs.name === 'applynow_button' && !['disabled', 'formaction', 'formmethod', 'onclick']
      .some(attribute => Object.hasOwn(button.attrs, attribute)), 'role application button changed')
    return { id: hidden('job_id'), title: (hidden('job_title') || '').replace(/\s+/g, ' ').trim(), reference: hidden('job_front_id') }
  }

  const rows = blocks.map(block => {
    const card = one(byClass(block, 'accordion-job-listing'), 'role header')
    const panel = one(byClass(block, 'accordion-collapse'), 'role panel')
    const toggle = one(document.nodes(node => node.tag === 'button' && node.attrs['data-bs-toggle'] === 'collapse', card), 'role toggle')
    requireSource(/^flush-collapse\d+$/.test(panel.attrs.id)
      && document.nodes(node => node.attrs.id === panel.attrs.id).length === 1
      && toggle.attrs.type === 'button' && !Object.hasOwn(toggle.attrs, 'disabled')
      && toggle.attrs['aria-controls'] === panel.attrs.id && toggle.attrs['data-bs-target'] === '#' + panel.attrs.id
      && panel.attrs['data-bs-parent'] === '#accordionFlushExample', 'role toggle and panel disagree')
    const role = readForm(card)
    const title = field(card, 'job-title')
    const location = field(card, 'job-location')
    const cities = location.split('/').map(city => city.trim())
    const isIndia = cities.every(city => filterLocations.has(city) && indiaCities.has(city))
    requireSource(/^[1-9]\d*$/.test(role.id) && Number.isSafeInteger(Number(role.id)) && /^RYS-JID-\d+$/.test(role.reference)
      && role.reference === field(panel, 'job-detail-id') && JSON.stringify(role) === JSON.stringify(readForm(panel))
      && title && title === role.title && title === field(panel, 'job-description') && location, 'role identity or worksite is incomplete')
    const details = one(byClass(panel, 'job-content'), 'role description')
    requireSource(Number.isInteger(details.sourceCloseStart), 'role description is unclosed')
    const description = extractActiveDescription(html.slice(details.sourceOpenEnd, details.sourceCloseStart))
    requireSource(description?.length >= 80, 'missing role description for ' + role.id)
    const postedOn = field(panel, 'job-detail-publish')
    const openings = field(panel, 'job-detail-openings')
    requireSource(/^[1-9]\d*$/.test(openings) && Number.isSafeInteger(Number(openings)), 'invalid vacancy count for ' + role.id)
    return { ...role, location, cities, isIndia, description, postedOn, postingDate: dateOnly(postedOn), openings: Number(openings) }
  })
  for (const key of ['id', 'reference']) {
    requireSource(new Set(rows.map(row => row[key])).size === rows.length, 'duplicate role ' + key)
  }
  const client = one(document.nodes(node => node.tag === 'script' && node.attrs.src?.startsWith(clientUrl + '?')), 'job filter script')
  const url = new URL(client.attrs.src)
  requireSource(/^\?ver=[0-9.]+%20\d+$/.test(url.search) && !url.hash, 'unreviewed job filter URL')
  return { rows, clientUrl: url.href }
}

export async function collectCurrentOpenings({ fetchImpl = fetch, signal, fetchText } = {}) {
  requireSource(!fetchText, 'fetchImpl must provide the response status and final URL')
  const deadline = AbortSignal.timeout(55000)
  const control = signal ? AbortSignal.any([deadline, signal]) : deadline
  const fetchPublic = async (url, accept = 'text/html') => {
    control.throwIfAborted()
    const requestSignal = AbortSignal.any([control, AbortSignal.timeout(15000)])
    const response = await fetchImpl(url, {
      method: 'GET', redirect: 'manual', credentials: 'omit', signal: requestSignal,
      headers: { Accept: accept, 'User-Agent': 'JobverifyScraper/1.0' },
    })
    requireSource(response.status === 200 && response.url === url, 'HTTP ' + response.status + ' or changed URL for ' + url)
    const body = await response.text()
    requestSignal.throwIfAborted()
    requireSource(Buffer.byteLength(body) <= 2 * 1024 * 1024, 'unexpected response size')
    return body
  }

  const landing = readNativeDocument(await fetchPublic(homepage))
  requireSource(landing.nodes(node => node.tag === 'a' && node.attrs.href === board
    && /\bCurrent Openings\b/i.test(landing.text(node))).length, 'employer does not declare the openings board')
  const indiaCities = officeCities(await fetchPublic(contact))
  const loadRoster = async () => {
    const result = readRoster(await fetchPublic(board), indiaCities)
    const client = await fetchPublic(result.clientUrl, 'text/javascript, application/javascript')
    const digest = createHash('sha256').update(client).digest('hex')
    return { rows: result.rows, digest }
  }

  const opening = await loadRoster()
  const closing = await loadRoster()
  requireSource(JSON.stringify(opening) === JSON.stringify(closing), 'board inventory changed during collection')
  const verifiedAt = new Date().toISOString()
  const india = closing.rows.filter(row => row.isIndia)
  const gaps = []
  if (closing.digest !== reviewedClient) gaps.push('unreviewed-job-filter')
  if (!closing.rows.length) gaps.push('unreviewed-empty-state')
  if (india.length < closing.rows.length) gaps.push('unresolved-role-worksites')
  const complete = gaps.length === 0
  const jobs = india.map(row => ({
    source: catalog.source, company: catalog.companyName, title: row.title, jobId: row.id,
    nativePostingReference: row.reference, country: 'India', city: row.cities[0], location: row.location,
    locations: row.cities.map(city => ({ city, location: city, country: 'India' })),
    sourceCountryEvidence: { surface: contact + '#india-address', locations: row.cities },
    postingDate: row.postingDate, sourcePostingDateIsExact: false, sourceNativePostedOn: row.postedOn,
    sourceDescription: row.description, jobDescription: row.description, sourceNativeVacancyCount: row.openings,
    sourceUrl: board, applyUrl: board, link: board, applicationUrlIsGeneric: true,
    sourceNativeApplication: { method: 'POST', action: application, jobId: row.id, postingReference: row.reference },
    sourceDetailComplete: true, sourceListingComplete: complete, sourceScopeComplete: false,
    lifecycleCleanupAllowed: false, scrapedAt: verifiedAt,
  }))

  attachSourceObservationEvidence(jobs, {
    source: catalog.source, recordKind: 'vacancy-rows', observedRecordCount: closing.rows.length,
    observedVacancyCount: closing.rows.length, sourceScopeComplete: false,
  })
  return attachInventoryEvidence(jobs, {
    status: complete ? 'complete-inventory' : 'coverage-gap',
    surface: board, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
    pagesFetched: 2, reportedTotal: closing.rows.length, indiaFacetCount: complete ? india.length : null, verifiedAt,
    reason: complete ? 'paired-employer-rosters-and-reviewed-local-worksite-filter' : gaps.join(','),
  })
}
