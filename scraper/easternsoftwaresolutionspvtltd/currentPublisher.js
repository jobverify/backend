import { createHash } from 'node:crypto'

import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { ActiveNativeContentError, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const source = 'easternsoftwaresolutionspvtltd'
const homepageTitle = 'ESS India - Enterprise ERP & Digital Transformation | ESS India'
const homepageCanonical = 'https://essindia.com/index'
const positionsComponent = '35'
const positionsBlock = 'dc0e409e-fc20-4165-b740-29a176e17542-6'
const positionsClient = '/_next/static/chunks/07p1ajt1sxm5g.js'
const positionFields = ['type', 'title', 'location', 'department', 'experience', 'description']
const reviewedFooterCompletion = 'f55edd9b68b07603e36a825b6b24979099aae29c4a6bf5d3f329bc9c3da1acd1'
const employerOrigins = new Set(['https://www.essindia.com', 'https://essindia.com'])
const childNodes = node => node.children.filter(child => typeof child !== 'string')
const retained = node => [node, ...childNodes(node).flatMap(retained)]
const clean = value => decodeNativeEntities(value).replace(/\s+/g, ' ').trim()
const digest = value => createHash('sha256').update(value).digest('hex')
const fail = message => firstPartyFailure(source, message, {
  failureKind: 'surface_drift_or_fail_closed', sourceScopeComplete: false, incompleteScope: true,
})
function need(condition, message) { if (!condition) throw fail(message) }
function one(nodes, label) {
  need(nodes.length === 1, `Missing or ambiguous ${label}`)
  return nodes[0]
}
function read(html) {
  try { return readNativeDocument(html, { sourceRanges: true }) }
  catch (error) {
    if (!(error instanceof ActiveNativeContentError)) throw error
    throw fail(error.message)
  }
}
function literalJson(text, label) {
  try { return JSON.parse(text) }
  catch { throw fail(`Invalid ESS ${label} declaration`) }
}

function nativePage(html, title, canonical, requireCanonical = true) {
  const document = read(html)
  const root = one(document.nodes(node => node.tag === 'root'), 'ESS document')
  const page = one(document.nodes(node => node.tag === 'html'), 'ESS HTML')
  const body = one(document.nodes(node => node.tag === 'body'), 'ESS body')
  const head = one(document.nodes(node => node.tag === 'head'), 'ESS head')
  const nodes = retained(root)
  need(childNodes(root).includes(page) && childNodes(page).includes(head) && childNodes(page).includes(body)
    && !nodes.some(node => node.tag === 'base'), 'The ESS document boundary changed')
  const names = document.nodes(node => node.tag === 'title' && node.sourceNamespace === 'html')
  const owner = !requireCanonical && childNodes(head).includes(names[0]) ? head : body
  const metadata = [
    [node => node.tag === 'title' && node.sourceNamespace === 'html', node => decodeNativeEntities(node.raw) === title],
    [node => node.tag === 'link' && node.attrs.rel?.toLowerCase() === 'canonical', node => node.attrs.href === canonical, !requireCanonical],
    [node => node.tag === 'meta' && node.attrs.property === 'og:url', node => node.attrs.content === canonical, !requireCanonical],
    [node => node.tag === 'meta' && node.attrs.property === 'og:site_name', node => node.attrs.content === 'ESS India'],
  ]
  if (!requireCanonical) metadata.push([node => node.tag === 'meta' && node.attrs.property === 'og:title', node => node.attrs.content === title])
  need(metadata.every(([matches, qualifies, optional]) => {
    const matching = document.nodes(matches)
    return optional && matching.length === 0
      || matching.length === 1 && childNodes(owner).includes(matching[0]) && qualifies(matching[0])
  }), 'The active ESS India publisher metadata changed')
  return { document, body, nodes }
}

export function verifyEssHomepage(html, url) {
  const publisher = new URL(url)
  need(employerOrigins.has(publisher.origin) && !publisher.username && !publisher.password
    && publisher.pathname === '/' && !publisher.search && !publisher.hash, 'The ESS origin or homepage scope changed')
  const { document, body, nodes } = nativePage(html, homepageTitle, homepageCanonical)

  const marker = one(nodes.filter(node => node.attrs.id === 'B:3'), 'ESS footer preparation marker')
  const segment = one(nodes.filter(node => node.attrs.id === 'S:3'), 'ESS footer stream segment')
  const layout = one(childNodes(body).filter(node => node.tag === 'div' && !node.inert && childNodes(node).includes(marker)), 'active ESS layout')
  const layoutChildren = childNodes(layout)
  const fallback = layoutChildren[layoutChildren.indexOf(marker) + 1]
  const scripts = document.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type
    && !Object.hasOwn(node.attrs, 'nomodule') && digest(node.raw ?? '') === reviewedFooterCompletion)
  const completion = one(scripts, 'reviewed ESS footer completion')
  need(marker.tag === 'template' && marker.sourceNamespace === 'html' && Object.keys(marker.attrs).length === 1
    && fallback?.tag === 'footer' && /<!--\$\?-->\s*$/.test(html.slice(0, marker.sourceStart))
    && html.slice(marker.sourceOpenEnd, marker.sourceCloseStart).trim() === ''
    && html.slice(marker.sourceEnd, fallback.sourceStart).trim() === ''
    && /^\s*<!--\/\$-->/.test(html.slice(fallback.sourceEnd))
    && segment.tag === 'div' && Object.hasOwn(segment.attrs, 'hidden') && Object.keys(segment.attrs).length === 2
    && childNodes(body).includes(segment) && childNodes(body).includes(completion) && segment.sourceEnd <= completion.sourceStart,
  'The ESS careers footer is outside the reviewed browser render')

  const completed = read(html.slice(segment.sourceOpenEnd, segment.sourceCloseStart))
  const footer = one(completed.nodes(node => node.tag === 'footer' && completed.hasClass(node, 'site-footer')), 'rendered ESS careers footer')
  need(/Eastern Software Solutions Pvt\. Ltd.?\s+All Rights Reserved/i.test(completed.text(footer)), 'The careers footer employer identity changed')
  const link = one(completed.nodes(node => node.tag === 'a' && completed.text(node) === 'Career', footer), 'rendered ESS Career link')
  need(link.attrs.href === '/careers', 'The employer-declared ESS Career URL changed')
  return new URL(link.attrs.href, publisher).href
}

function declaredPositions(document) {
  const push = /^self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\);?$/
  const fragments = document.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type
    && !Object.hasOwn(node.attrs, 'nomodule')).map(node => push.exec((node.raw ?? '').trim())).filter(Boolean)
  const flight = fragments.map(match => literalJson(match[1], 'React Flight')).join('').split('\n')
  const component = one(flight.filter(line => line.startsWith(`${positionsComponent}:I`)), 'ESS positions client declaration')
  const module = literalJson(component.slice(4), 'positions client')
  need(Array.isArray(module), 'The ESS positions client registration is unavailable')
  const [moduleId, chunks, exported] = module
  need(moduleId === 90707 && exported === 'default' && Array.isArray(chunks) && chunks.includes(positionsClient)
    && document.nodes(node => node.tag === 'script' && node.attrs.src === positionsClient
      && !Object.hasOwn(node.attrs, 'nomodule') && /^(?:|module|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type ?? '')).length === 1,
  'The reviewed ESS positions client registration changed')

  const line = one(flight.filter(row => row.includes(`"${positionsBlock}"`) && row.includes('"title":"Open Positions"')),
    'ESS positions content declaration')
  const blocks = []
  function visit(value) {
    if (Array.isArray(value) && value[0] === '$' && value[1] === `$L${positionsComponent}` && value[2] === positionsBlock) {
      blocks.push(value[3]?.content)
    }
    if (value && typeof value === 'object') Object.values(value).forEach(visit)
  }
  visit(literalJson(line.slice(line.indexOf(':') + 1), 'positions content'))
  const block = one(blocks, 'ESS authored positions block')
  need(block?.title === 'Open Positions' && Array.isArray(block.positions) && block.positions.length > 0,
    'The ESS authored positions roster is missing')
  return block.positions.map(record => {
    need(record && Object.keys(record).length === positionFields.length
      && positionFields.every(field => typeof record[field] === 'string' && record[field].trim() === record[field] && record[field]),
    'An ESS authored position changed its field contract')
    return Object.fromEntries(positionFields.map(field => [field, record[field]]))
  })
}

export function verifyEssCareers(html, url) {
  const { document } = nativePage(html, 'Careers | ESS India', url)
  const main = one(document.nodes(node => node.tag === 'main'), 'ESS careers main')
  const heading = one(document.nodes(node => node.tag === 'h2' && document.text(node) === 'Open Positions', main), 'ESS Open Positions heading')
  const section = one(document.nodes(node => node.tag === 'section' && document.nodes(child => child === heading, node).length, main),
    'ESS Open Positions section')
  const list = one(document.nodes(node => node.tag === 'div' && document.hasClass(node, 'space-y-4'), section), 'ESS visible role list')
  const raw = declaredPositions(document)
  const cards = childNodes(list)
  need(cards.length === raw.length, 'The rendered and authored ESS role counts differ')
  const rendered = cards.map(card => {
    const title = one(document.nodes(node => node.tag === 'h3', card), 'ESS role heading')
    const summary = one(document.nodes(node => node.tag === 'p', card), 'ESS role overview')
    const info = one(document.nodes(node => node.tag === 'div' && childNodes(node).includes(title), card), 'ESS role information')
    const department = childNodes(info)[0]
    const action = one(document.nodes(node => node.tag === 'button', card), 'ESS on-page role control')
    need(department?.tag === 'div' && document.text(action) === 'View & Apply'
      && !document.nodes(node => ['a', 'form', 'iframe'].includes(node.tag), card).length
      && !Object.keys(action.attrs).some(key => /^(?:form|on|href)/i.test(key)), 'An ESS position changed its owned on-page role control')
    const field = icon => document.text(one(document.nodes(node => node.tag === 'div' && childNodes(node)
      .some(child => child.tag === 'svg' && document.hasClass(child, icon)), info), `ESS role field ${icon}`))
    return { type: field('lucide-briefcase'), title: document.text(title), location: field('lucide-map-pin'),
      department: document.text(department), experience: field('lucide-clock'), description: document.text(summary) }
  })
  need(JSON.stringify(rendered) === JSON.stringify(raw) && new Set(raw.map(role => role.title)).size === raw.length,
    'The ESS visible role data and authored positions disagree')
  need(raw.every(role => ['Remote', 'Hybrid', 'In-office'].includes(role.location)), 'The ESS role location contract changed')
  return raw
}

const roleSections = { responsibilities: 'Key Responsibilities', requirements: 'Requirements',
  niceToHave: 'Nice to Have', whatWeOffer: 'What We Offer' }

export function verifyEssRole(html, url, record) {
  const expectedTitle = `${record.title} | Careers at ESS India | ESS India`
  const { document } = nativePage(html, expectedTitle, url, false)
  const main = one(document.nodes(node => node.tag === 'main'), 'ESS role main')
  const heading = one(document.nodes(node => node.tag === 'h1', main), 'ESS role title')
  const hero = one(document.nodes(node => node.tag === 'section' && document.nodes(child => child === heading, node).length, main), 'ESS role header')
  const field = icon => document.text(one(document.nodes(node => node.tag === 'div' && childNodes(node)
    .some(child => child.tag === 'svg' && document.hasClass(child, icon)), hero), `ESS detail field ${icon}`))
  const locations = document.nodes(node => node.tag === 'div' && childNodes(node).some(child =>
    child.tag === 'img' && child.attrs.src === '/Contact us/location-pin-alt-1_svgrepo.com.png'), hero).map(node => document.text(node))
  need(document.text(heading) === record.title && field('lucide-clock') === clean(record.experience)
    && field('lucide-briefcase') === clean(record.type) && field('lucide-building') === clean(record.department)
    && JSON.stringify(locations) === JSON.stringify(record.location.split(',').map(clean)),
  'ESS role title, employment facts or workplaces differ from the native listing')

  const descriptionHeading = one(document.nodes(node => node.tag === 'h2' && document.text(node) === 'About the Role', main), 'ESS role description heading')
  const descriptionBlock = one(document.nodes(node => node.tag === 'div' && childNodes(node).includes(descriptionHeading), main), 'ESS role description block')
  const description = one(document.nodes(node => node.tag === 'p', descriptionBlock), 'ESS full role description')
  need(document.text(description) === clean(record.aboutText), 'The ESS role description differs from its native about-text field')
  for (const [field, label] of Object.entries(roleSections)) {
    const sections = document.nodes(node => node.tag === 'h2' && document.text(node) === label, main)
    if (!sections.length && !record[field].length) continue
    const sectionTitle = one(sections, `ESS ${label} heading`)
    const block = one(document.nodes(node => node.tag === 'div' && childNodes(node).includes(sectionTitle), main), `ESS ${label} block`)
    const items = document.nodes(node => node.tag === 'li', block).map(node => document.text(node))
    need(JSON.stringify(items) === JSON.stringify(record[field].map(clean)), `The ESS role ${label} differs from its native listing`)
  }
  one(document.nodes(node => node.tag === 'h3' && document.text(node) === 'Apply Now', main), 'ESS on-page application heading')
  const form = one(document.nodes(node => node.tag === 'form' && document.nodes(child => child.tag === 'button'
    && child.attrs.type === 'submit' && document.text(child) === 'Submit Application', node).length, main), 'ESS on-page application form')
  need(!form.attrs.action, 'The ESS role no longer shows an on-page application form')
  return true
}
