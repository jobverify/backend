import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

export const CAREERS_PAGE_URL = 'https://www.innovationincubator.com/careers/'
const company = 'Innovation Incubator'
const pageTitle = `Careers - ${company}`
const site = new URL(CAREERS_PAGE_URL).origin
const emptyCopy = 'No current openings are listed right now. We are always glad to hear from people who want to build with us. Tell us about yourself and the work you are looking for, and we will be in touch when a matching role opens.'
const fieldSpecificToPosting = /job|role|requisition|posting/i
const childElements = node => node.children.filter(child => typeof child !== 'string' && !child.inert)
const descendants = (node, predicate) => [...(predicate(node) ? [node] : []), ...childElements(node).flatMap(child => descendants(child, predicate))]
const hasClass = (node, name) => node.attrs.class?.split(/\s+/).includes(name)

function currentIdentity(html, document) {
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const { titles } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== pageTitle || canonical.length !== 1 || canonical[0].attrs.href !== CAREERS_PAGE_URL) return null
  const data = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
  let entities
  try {
    entities = data.flatMap(node => {
      const value = JSON.parse(node.raw)
      return Array.isArray(value) ? value : value['@graph'] ?? [value]
    })
  } catch {
    return null
  }
  const typed = (entity, type) => [entity?.['@type']].flat().includes(type)
  const brand = entities.filter(entity => typed(entity, 'Organization') && entity.name === company && entity['@id'] === `${site}/#person`)
  const website = entities.filter(entity => typed(entity, 'WebSite') && entity.name === company && entity.url === site)
  const careers = entities.filter(entity => typed(entity, 'WebPage') && entity.name === pageTitle && entity.url === CAREERS_PAGE_URL)
  return brand.length === 1 && website.length === 1 && careers.length === 1
    ? { hasStructuredPosting: entities.some(entity => typed(entity, 'JobPosting')) } : null
}

function roleDeclaration(node) {
  if (node.tag !== 'a' || !node.attrs.href || !URL.canParse(node.attrs.href, CAREERS_PAGE_URL)) return false
  const url = new URL(node.attrs.href, CAREERS_PAGE_URL)
  return url.origin === site
    ? /^\/(?:job|jobs|job-openings|vacancies)\/[^/]+/i.test(url.pathname)
    : /^(?:jobs\.|job-boards\.|careers\.)/i.test(url.hostname)
      || /\/(?:jobs?|careers|vacancy|vacancies|apply)(?:\/|$)/i.test(url.pathname)
}

export function inspectCurrentPublisher(html) {
  const document = readNativeDocument(html)
  const identity = currentIdentity(html, document)
  if (!identity) return null
  const view = readVisibleNativeDocument(html)
  const root = view.nodes(node => node.tag === 'root')[0]
  const marks = view.nodes(node => node.attrs.id === 'current_openings')
  const parents = descendants(root, node => childElements(node).includes(marks[0]))
  const findings = { canonical: CAREERS_PAGE_URL, verifiedEmpty: false }
  if (identity.hasStructuredPosting || descendants(root, roleDeclaration).length || view.nodes(node => node.tag === 'iframe').length
      || marks.length !== 1 || parents.length !== 1 || marks[0].tag !== 'span' || !hasClass(marks[0], 'anchor')) return findings

  const children = childElements(parents[0])
  const position = children.indexOf(marks[0])
  const [heading, statement, actions, next] = children.slice(position + 1, position + 5)
  if (!heading || !statement || !actions || !next || next.attrs.id !== 'benefits' || !hasClass(next, 'anchor')
      || !hasClass(heading, 'heading') || !hasClass(statement, 'prose') || !hasClass(actions, 'actions')
      || descendants(heading, node => node.tag === 'h2' && view.text(node) === 'Current Openings').length !== 1
      || view.text(statement) !== emptyCopy || descendants(statement, node => ['a', 'button', 'form', 'iframe'].includes(node.tag)).length) return findings

  const controls = descendants(actions, node => ['a', 'button', 'form', 'iframe'].includes(node.tag))
  const forms = view.nodes(node => node.attrs.id === 'contact-form')
  if (controls.length !== 1 || controls[0].tag !== 'a' || controls[0].attrs.href !== '#contact-form' || view.text(controls[0]) !== 'Register your interest'
      || forms.length !== 1 || forms[0].tag !== 'form' || !hasClass(forms[0], 'form--contact')
      || descendants(forms[0], node => ['input', 'select', 'textarea'].includes(node.tag) && fieldSpecificToPosting.test(node.attrs.name ?? '')).length) return findings

  return { ...findings, verifiedEmpty: true, declaration: 'Current Openings: no current openings are listed right now',
    interestControl: '#contact-form', activeRoleCount: 0 }
}
