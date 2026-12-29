import { createHash } from 'node:crypto'
import { activeHead, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { buildHttpError } from '../../scraper-support/utils/fetch.js'

const HOME = 'https://www.outdoors91.com/'
const TERMS = HOME + 'terms'
const PAGE = HOME + 'career'
const STYLESHEET = HOME + 'public/build/91/web/css/bundle.css'
const ACCORDION = HOME + 'public/build/91/web/js/bundle-min.js'
// Both published pairs serve the same reviewed stylesheet and controller.
const PRESENTATIONS = [
  { stylesheet: STYLESHEET + '?id=798', controller: ACCORDION + '?id=823' },
  { stylesheet: STYLESHEET + '?id=799', controller: ACCORDION + '?id=824' },
]
const CSS_SHA = '5d1d537d5331e053829cfaba3c03a2951ae973b7654c76078471ec2ef93c5ffb'
const CLIENT_SHA = 'f59a03b6340a6159cdd477802c18b84148e6a2bdb8e4cc7b2ad7601eb587b2ed'
const EMPLOYER = 'Alphavector (India) Pvt. Ltd'
const sha = value => createHash('sha256').update(value).digest('hex')
const norm = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const current = (condition, message) => { if (!condition) throw Error('Alphavector current native inventory: ' + message) }
const bound = (value, fallback, maximum) => { const n = value ?? fallback; current(Number.isInteger(n) && n > 0 && n <= maximum, 'invalid source bound'); return n }
const elements = node => (node.children || []).filter(child => typeof child === 'object')

function document(html) {
  const doc = readNativeDocument(html), root = doc.nodes(() => true)[0], parents = new Map()
  const visit = node => { for (const child of elements(node)) { parents.set(child, node); visit(child) } }
  visit(root)
  const inside = (node, parent) => { for (let item = node; item; item = parents.get(item)) if (item === parent) return true; return false }
  // This exact class has display:none!important in the current pinned CSS.
  // Accordion panels differ: the pinned controller expands their contents.
  const hidden = node => { for (let item = node; item; item = parents.get(item)) if (item.inert || doc.hasClass(item, 'hide')) return true; return false }
  const rawText = doc.text
  const visibleCopy = node => typeof node !== 'object' ? node : hidden(node) ? { ...node, inert: true, children: [] } : { ...node, children: (node.children || []).map(visibleCopy) }
  doc.text = node => rawText(visibleCopy(node))
  const cssHidden = node => { for (let item = node; item; item = parents.get(item)) if (doc.hasClass(item, 'hide')) return true; return false }
  // The HTML reader marks iframe contents inert while preserving activeFrame
  // on the frame itself, including srcdoc frames without a remote URL.
  const frames = node => (node.activeFrame === true && !cssHidden(node) ? 1 : 0) + (!hidden(node) ? elements(node).reduce((count, child) => count + frames(child), 0) : 0)
  return { doc, root, inside, hidden, rawText, frames, descendants: parent => doc.nodes(node => inside(node, parent)) }
}

function home(html) {
  const { doc } = document(html)
  current(activeHead(html).titles.some(title => /^Ninety One Official \|/.test(title)), 'current corporate publisher identity missing')
  for (const url of [TERMS, PAGE]) current(doc.nodes(n => n.tag === 'a' && n.attrs.href && new URL(n.attrs.href, HOME).href === url).length > 0, 'current corporate publisher does not declare ' + url)
}

function ownership(html) {
  const { doc, root } = document(html), text = doc.text(root)
  current(activeHead(html).titles.length === 1 && activeHead(html).titles[0] === 'Ninety One Cycles | Terms and Conditions:', 'current employer ownership publisher changed')
  current(text.includes('This website www.outdoors91.com') && text.includes('is owned and operated by ' + EMPLOYER + ' bearing Corporate Identity Number U51909GJ1987PTC009908'), 'current employer ownership is unqualified')
  const address = text.match(/having its registered office at (101-108, 10th Floor, City Center, Swastik Cross Road, C\.G\. Road, Navrangpura, Ahmedabad, Gujarat-380009)\./)
  return address ? { kind: 'current-employer-role-office-and-city-state-postal-address-match', inferred: true, publisherURL: TERMS, employer: EMPLOYER, officeAddress: address[1], officeCity: 'Ahmedabad', officeState: 'Gujarat', postalCode: '380009', country: 'India', sourceNativeCountry: null } : null
}

function careerPublisher(html) {
  const ctx = document(html), { doc, hidden, frames, root } = ctx
  current(activeHead(html).titles.length === 1 && activeHead(html).titles[0] === 'Work with us at 91 | Ninety One Careers', 'current careers publisher changed')
  current(doc.nodes(n => n.tag === 'main' && n.attrs.id === 'careerMain' && !hidden(n)).length === 1, 'active career main is missing')
  current(doc.nodes(n => n.tag === 'h1' && doc.text(n) === 'Join our Team' && !hidden(n)).length === 1, 'active recruitment heading missing')
  current(frames(root) === 0 && activeRecruitmentNavigationDeclarations(html).length === 0, 'additional recruitment frame or navigation leaves scope unqualified')
  const stylesheets = doc.nodes(n => n.tag === 'link' && n.attrs.rel === 'preload' && n.attrs.as === 'style'
    && n.attrs.onload === "this.onload=null;this.rel='stylesheet'" && PRESENTATIONS.some(profile => n.attrs.href === profile.stylesheet))
  current(stylesheets.length === 1, 'current presentation stylesheet declaration changed')
  const presentation = PRESENTATIONS.find(profile => profile.stylesheet === stylesheets[0].attrs.href)
  const controllers = doc.nodes(n => n.tag === 'script' && PRESENTATIONS.some(profile => n.attrs.src === profile.controller))
  current(controllers.length === 1 && controllers[0].attrs.src === presentation.controller, 'current accordion controller declaration changed')
  current(doc.nodes(n => n.tag === 'a' && n.attrs.href === TERMS && !hidden(n)).length > 0, 'current careers page does not declare employer ownership')
  for (const node of doc.nodes(n => n.tag === 'a' && n.attrs.href && !hidden(n))) {
    const href = new URL(node.attrs.href, PAGE), label = doc.text(node)
    if (/career|\bjobs?\b|openings?|vacancies|\bpositions?\b|apply now|join (?:our )?team/i.test(label) || /\/(?:careers?|jobs?)(?:\/|$)/i.test(href.pathname)) {
      current([PAGE, PAGE + '#jobapply', 'mailto:jobs@outdoors91.com'].includes(href.href), 'additional public recruitment handoff leaves scope unqualified: ' + href.href)
    }
  }
  return { ...ctx, presentation }
}

function inventory({ doc, inside, hidden, rawText, descendants }, maxRoles) {
  const main = doc.nodes(n => n.tag === 'main' && n.attrs.id === 'careerMain')[0]
  const sections = doc.nodes(n => n.tag === 'section' && inside(n, main) && doc.hasClass(n, 'formSec') && !hidden(n))
  current(sections.length === 1 && descendants(sections[0]).filter(n => n.tag === 'h2' && doc.text(n) === 'Current Openings').length === 1, 'active current-opening inventory section missing')
  const lists = descendants(sections[0]).filter(n => doc.hasClass(n, 'jobList') && !hidden(n))
  current(lists.length === 1, 'native role inventory list missing or ambiguous')
  const cards = elements(lists[0])
  current(cards.length > 0 && cards.length <= maxRoles, 'empty or bounded role cards cannot establish a complete inventory')
  const rows = [], excludedHiddenRoles = []
  for (const card of cards) {
    const nodes = descendants(card), titleNodes = nodes.filter(n => n.tag === 'h3' && nodes.some(parent => doc.hasClass(parent, 'jobDesc') && inside(n, parent)))
    if (hidden(card)) { excludedHiddenRoles.push({ title: titleNodes.length === 1 ? rawText(titleNodes[0]) : null, reason: 'inactive-role-container-in-current-presentation' }); continue }
    current(card.tag === 'div' && titleNodes.length === 1, 'native role card title is missing or ambiguous')
    const accordion = elements(card).filter(n => doc.hasClass(n, 'accordion')), panels = elements(card).filter(n => doc.hasClass(n, 'accordionPanel'))
    current(accordion.length === 1 && panels.length === 1 && elements(card).indexOf(panels[0]) === elements(card).indexOf(accordion[0]) + 1, 'native role accordion/detail association changed')
    const locations = nodes.filter(n => doc.hasClass(n, 'location') && inside(n, accordion[0]))
    current(locations.length === 1 && doc.text(locations[0]), 'native role location is missing or ambiguous')
    const title = doc.text(titleNodes[0]), location = doc.text(locations[0]), description = norm(doc.text(card))
    current(title.length >= 3, 'active native role title is missing')
    const panelNodes = descendants(panels[0]), headings = panelNodes.filter(n => n.tag === 'h3')
    const sections = headings.map((heading, index) => {
      const start = panelNodes.indexOf(heading), end = index + 1 < headings.length ? panelNodes.indexOf(headings[index + 1]) : panelNodes.length
      return { label: doc.text(heading), items: panelNodes.slice(start + 1, end).filter(n => n.tag === 'li').map(n => doc.text(n)), text: panelNodes.slice(start + 1, end).filter(n => n.tag === 'p').map(n => doc.text(n)).join(' ') }
    })
    const locationText = sections.find(section => section.label === 'Location')?.text || ''
    rows.push({ title, location, description, sections, locationText })
  }
  current(rows.length > 0 && new Set(rows.map(row => row.title)).size === rows.length, 'empty or duplicate published native role inventory')
  current(doc.nodes(n => doc.hasClass(n, 'jobDesc') && !hidden(n)).length === rows.length, 'additional native role cards leave scope unqualified')
  return { rows, excludedHiddenRoles, rawRoleCards: cards.length }
}

function qualifiedRole(row, office) {
  const criteria = row.sections.filter(section => section.label === 'Job Qualifications:')
  current(row.description.length >= 700 && criteria.length === 1 && criteria[0].items.filter(item => item.length >= 20).length >= 2 && criteria[0].items.join(' ').length >= 100, 'full required native criteria are missing')
  current(row.locationText.includes('This role will be based in our ' + row.location + ' office.'), 'native card/detail location differs')
  current(!/application deadline|closing date|valid through|walk[ -]in|apply before/i.test(row.description), 'native lifecycle statement requires current qualification')
  const countryEvidence = office && row.location === office.officeCity ? { ...office, nativeLocation: row.location, nativeOfficeStatement: row.locationText } : null
  const jobId = 'alphavector-' + sha(row.title + '\n' + row.location).slice(0, 20)
  return { source: 'alphavector', company: 'Alphavector', title: row.title, jobId, sourceNativeJobId: null, sourceIdentityMethod: 'current-publisher-title-and-location',
    country: countryEvidence ? 'India' : null, countryCode: countryEvidence ? 'IN' : null, location: row.location, sourceNativeCountry: null, sourceCountryEvidence: countryEvidence,
    sourceUrl: PAGE, jobUrl: PAGE, link: PAGE, applyUrl: PAGE + '#jobapply', companyCareerPage: PAGE, jobDescription: row.description, description: row.description,
    postingDate: null, closingDate: null, sourceDateEvidence: { kind: 'current-role-publication-without-native-posting-or-closing-dates' },
    sourceEmployerVerified: true, sourceEmployerEvidence: { employer: EMPLOYER, publisherURL: TERMS, brand: 'Ninety One', recruitmentURL: PAGE },
    sourceDetailComplete: true, sourceDescriptionComplete: true, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false, scrapedAt: new Date().toISOString() }
}

export async function runCurrentAlphavector({ fetchImpl = globalThis.fetch, signal, maxRequests, maxRoles, maxJobs, sourceTimeoutMs } = {}) {
  const requestLimit = bound(maxRequests, 10, 30), roleLimit = bound(maxRoles, 50, 150), jobLimit = maxJobs == null ? null : bound(maxJobs, 50, 150)
  const timeout = AbortSignal.timeout(bound(sourceTimeoutMs, 60000, 120000)), combined = signal ? AbortSignal.any([signal, timeout]) : timeout
  const receipts = [], jobs = [], recoveredRecords = [], heldRecords = []
  let requests = 0
  async function read(url) {
    combined.throwIfAborted(); current(++requests <= requestLimit, 'source request bound reached')
    const response = await fetchImpl(url, { method: 'GET', redirect: 'error', credentials: 'omit', headers: { Accept: 'text/html,text/css,application/javascript' }, signal: AbortSignal.any([combined, AbortSignal.timeout(15000)]) })
    if (response.status !== 200) { const error = buildHttpError(response, url); if ([403, 429].includes(response.status)) error.abortRetries = true; await response.body?.cancel().catch(() => {}); throw error }
    current(!response.url || response.url === url, 'current publisher response URL changed')
    const reader = response.body?.getReader(), chunks = []
    let bytes = 0
    if (reader) try { for (;;) { const part = await reader.read(); if (part.done) break; bytes += part.value.length; current(bytes <= 2 * 1024 * 1024, 'response body bound reached'); chunks.push(Buffer.from(part.value)) } } finally { await reader.cancel().catch(() => {}) }
    combined.throwIfAborted(); const body = Buffer.concat(chunks).toString(); receipts.push({ url, method: 'GET', status: 200, bytes, sha256: sha(body) }); return body
  }
  home(await read(HOME))
  const office = ownership(await read(TERMS)), openingHTML = await read(PAGE)
  const openingPublisher = careerPublisher(openingHTML)
  current(sha(await read(openingPublisher.presentation.stylesheet)) === CSS_SHA, 'unreviewed presentation stylesheet')
  current(sha(await read(openingPublisher.presentation.controller)) === CLIENT_SHA, 'unreviewed native accordion controller')
  // This controller expands only the next accordion panel. It neither reveals
  // the CSS-hidden Product Designer container nor loads job inventory.
  const opening = inventory(openingPublisher, roleLimit)
  for (const row of opening.rows) {
    try {
      const job = qualifiedRole(row, office)
      recoveredRecords.push(job)
      current(job.country === 'India', 'native role country is unknown; no matching current employer office address')
      jobs.push(job)
    } catch (error) { heldRecords.push({ title: row.title, location: row.location, sourceNativeCountry: null, reason: error.message }) }
  }
  const closingPublisher = careerPublisher(await read(PAGE))
  current(closingPublisher.presentation === openingPublisher.presentation, 'closing publisher presentation changed')
  const closing = inventory(closingPublisher, roleLimit)
  current(JSON.stringify(opening) === JSON.stringify(closing), 'closing native inventory changed')
  if (jobLimit && jobs.length > jobLimit) for (const job of jobs.splice(jobLimit)) heldRecords.push({ title: job.title, location: job.location, reason: 'source-result-bound-reached' })
  const complete = heldRecords.length === 0
  for (const job of jobs) { job.sourceListingComplete = complete; job.sourceScopeComplete = complete; job.lifecycleCleanupAllowed = complete }
  const audit = { source: 'alphavector', scope: 'current-employer-declared-public-career-accordion', nativeInventoryCount: opening.rows.length, rawRoleCards: opening.rawRoleCards,
    excludedHiddenRoles: opening.excludedHiddenRoles, recoveredRecords, heldRecords, knownIndiaRecords: recoveredRecords.filter(row => row.country === 'India').length, unknownCountryRecords: recoveredRecords.filter(row => row.country === null).length,
    returnedJobs: jobs.length, observedInventoryComplete: true, sourceScopeComplete: complete, lifecycleCleanupAllowed: complete, receipts }
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
  return attachInventoryEvidence(jobs, { status: complete ? 'complete-inventory' : jobs.length ? 'discovery-only' : 'coverage-gap', surface: PAGE, firstParty: true, listingComplete: complete,
    lifecycleCleanupAllowed: complete, pagesFetched: requests, reportedTotal: opening.rows.length, indiaFacetCount: complete ? jobs.length : null, verifiedAt: new Date().toISOString(),
    reason: 'current-Alphavector-owned-Ninety-One-publisher; pinned-public-accordion-and-hidden-role-presentation; ' + (complete ? 'complete-public-India-inventory' : 'native-role-qualification-holds') })
}
