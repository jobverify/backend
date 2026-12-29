import { createHash } from 'node:crypto'

import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { ActiveNativeContentError, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

export const SPEC_PUBLIC_HOME = 'https://spec-india.com/'
export const SPEC_PUBLIC_CAREERS = 'https://spec-india.com/about/career'
export const SPEC_PUBLIC_OPENINGS = 'https://spec-india.com/current-opening'
export const specFailure = (message, fields = {}) => firstPartyFailure('specindia', message, {
  failureKind: 'surface_drift_or_fail_closed', sourceScopeComplete: false, incompleteScope: true, ...fields,
})

const homeTitle = 'Software Development Company Since 1987 | SPEC India'
const careerTitle = 'IT Careers & Job Opportunities | SPEC INDIA'
const careerInitializer = '4009527b06902e2fcd3c2ce78c0652caf43bda1783d1577198d0c3919782c607'
const careerCompletion = 'a7b184efc6db3070eb138216ce988c4adb40b13a54bbbc308b9ff0be71f9e0eb'
const digest = value => createHash('sha256').update(value).digest('hex')
const children = node => node.children.filter(child => typeof child !== 'string')
const retained = node => [node, ...children(node).flatMap(retained)]
const text = value => decodeNativeEntities(value).replace(/\s+/g, ' ').trim()
export function verifySpec(condition, message) { if (!condition) throw specFailure(message) }
export function singleSpec(nodes, label) {
  verifySpec(nodes.length === 1, `Missing or ambiguous ${label}`)
  return nodes[0]
}

export function specNativeDocument(html) {
  try { return readNativeDocument(html, { sourceRanges: true }) }
  catch (error) {
    if (!(error instanceof ActiveNativeContentError)) throw error
    throw specFailure(error.message)
  }
}

function specPublisherPage(html, { title, canonical }) {
  const document = specNativeDocument(html)
  const root = singleSpec(document.nodes(node => node.tag === 'root'), 'SPEC publisher tree')
  const page = singleSpec(document.nodes(node => node.tag === 'html'), 'SPEC publisher HTML')
  const head = singleSpec(document.nodes(node => node.tag === 'head'), 'SPEC publisher head')
  const body = singleSpec(document.nodes(node => node.tag === 'body'), 'SPEC publisher body')
  const nodes = retained(root)
  verifySpec(children(root).includes(page) && children(page).includes(head) && children(page).includes(body)
    && !nodes.some(node => node.tag === 'base'), 'The SPEC active document ownership or base changed')
  const identity = [
    [node => node.tag === 'title' && node.sourceNamespace === 'html', node => text(node.raw) === title],
    [node => node.tag === 'link' && node.attrs.rel?.toLowerCase() === 'canonical', node => node.attrs.href === canonical],
    [node => node.tag === 'meta' && node.attrs.property === 'og:site_name', node => node.attrs.content === 'SPEC India'],
  ]
  verifySpec(identity.every(([matches, qualifies], index) => {
    const nodes = document.nodes(matches)
    if (title === undefined && (index === 0 || index === 2) && nodes.length === 0) return true
    return nodes.length === 1 && children(head).includes(nodes[0]) && qualifies(nodes[0])
  }), 'The SPEC publisher title, canonical or employer changed')
  return { document, body, nodes }
}

export function verifySpecHomepage(html) {
  const { document } = specPublisherPage(html, { title: homeTitle, canonical: 'https://www.spec-india.com' })
  const footer = singleSpec(document.nodes(node => node.tag === 'footer'), 'SPEC active publisher footer')
  const link = singleSpec(document.nodes(node => node.tag === 'a' && document.text(node) === 'Career', footer), 'SPEC owned Career link')
  verifySpec(link.attrs.href === '/about/career', 'The active SPEC career declaration changed')
  return SPEC_PUBLIC_CAREERS
}

function completeMain(html, page, mainClass) {
  const { document, body, nodes } = page
  const direct = children(body)
  const marker = singleSpec(nodes.filter(node => node.attrs.id === 'B:1'), 'SPEC careers fallback marker')
  const segment = singleSpec(nodes.filter(node => node.attrs.id === 'S:1'), 'SPEC careers content segment')
  const fallback = direct[direct.indexOf(marker) + 1]
  const scripts = document.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type
    && !Object.hasOwn(node.attrs, 'nomodule') && direct.includes(node))
  const initializer = singleSpec(scripts.filter(node => digest(node.raw ?? '') === careerInitializer), 'reviewed SPEC careers reveal initializer')
  const completion = singleSpec(scripts.filter(node => digest(node.raw ?? '') === careerCompletion), 'reviewed SPEC careers reveal completion')
  verifySpec(direct.includes(marker) && marker.tag === 'template' && marker.sourceNamespace === 'html' && Object.keys(marker.attrs).length === 1
    && html.slice(marker.sourceOpenEnd, marker.sourceCloseStart).trim() === '' && fallback?.tag === 'main'
    && /<!--\$\?-->\s*$/.test(html.slice(0, marker.sourceStart)) && html.slice(marker.sourceEnd, fallback.sourceStart).trim() === ''
    && /^\s*<!--\/\$-->/.test(html.slice(fallback.sourceEnd)), 'The pending SPEC careers main changed')
  verifySpec(direct.includes(segment) && segment.tag === 'div' && segment.sourceNamespace === 'html' && Object.hasOwn(segment.attrs, 'hidden')
    && Object.keys(segment.attrs).length === 2 && initializer.sourceEnd <= completion.sourceStart
    && segment.sourceEnd <= completion.sourceStart, 'The current SPEC recruiting section is not bound to its reviewed completion')
  const completed = specNativeDocument(html.slice(segment.sourceOpenEnd, segment.sourceCloseStart))
  const main = singleSpec(completed.nodes(node => node.tag === 'main' && completed.hasClass(node, mainClass)), 'SPEC completed recruiting main')
  return { document: completed, main }
}

export function verifySpecCareers(html) {
  const page = specPublisherPage(html, { title: careerTitle, canonical: 'https://www.spec-india.com/about/career' })
  const { document: completed, main } = completeMain(html, page, 'sp-page-career')
  const positions = singleSpec(completed.nodes(node => node.tag === 'section' && node.attrs.id === 'open-positions', main), 'SPEC completed openings section')
  const link = singleSpec(completed.nodes(node => node.tag === 'a' && completed.text(node) === 'Explore All', positions), 'SPEC openings handoff')
  verifySpec(link.attrs.href === '/current-opening', 'SPEC changed its exact careers-to-openings handoff')
  return SPEC_PUBLIC_OPENINGS
}

export function readSpecOpeningPage(html) {
  const page = specPublisherPage(html, { canonical: 'https://www.spec-india.com/current-opening' })
  const { document, main } = completeMain(html, page, 'sp-page-job-openings')
  const title = singleSpec(document.nodes(node => node.tag === 'h1', main), 'SPEC opening board heading')
  const section = singleSpec(document.nodes(node => node.tag === 'section' && document.hasClass(node, 'sp-job-openings'), main), 'SPEC openings roster section')
  const all = singleSpec(document.nodes(node => node.tag === 'a' && document.text(node) === 'All Departments', section), 'SPEC all-departments link')
  const grid = singleSpec(document.nodes(node => node.tag === 'ul' && document.hasClass(node, 'sp-job-grid'), section), 'SPEC role grid')
  verifySpec(document.text(title) === 'Current Openings' && all.attrs.href === '/current-opening', 'The SPEC all-departments board identity changed')
  const cards = children(grid).map(item => {
    const article = singleSpec(document.nodes(node => node.tag === 'article' && document.hasClass(node, 'job-card'), item), 'SPEC role card')
    const heading = singleSpec(document.nodes(node => node.tag === 'h3', article), 'SPEC role heading')
    const details = singleSpec(document.nodes(node => node.tag === 'button' && document.text(node) === 'View All Details', article), 'SPEC role details control')
    const location = singleSpec(document.nodes(node => node.tag === 'span' && document.text(node) === 'Ahmedabad, India', article), 'SPEC published role worksite')
    verifySpec(item.tag === 'li' && children(item).includes(article) && details.attrs.type === 'button'
      && details.attrs['aria-label'] === `View All Details: ${document.text(heading)}`
      && !Object.keys(details.attrs).some(key => /^(?:form|href|on)/i.test(key))
      && !document.nodes(node => ['a', 'form', 'iframe'].includes(node.tag), article).length,
    'The rendered SPEC position no longer has its reviewed on-page control')
    return { title: document.text(heading), location: document.text(location) }
  })
  return { document: page.document, body: page.body, cards }
}
