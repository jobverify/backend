import { isDeepStrictEqual } from 'node:util'

import { BRAND, HOME, need, publisher, schema } from './currentDeclarations.js'
import { cls, document, flow, norm, one } from './currentHtml.js'

export const CONTACT_URL = HOME + 'contact-us/'
const legalEmployer = 'Anand Engineering Products Pvt. Ltd.'
const namedUnit = /^Anand Engineering Products Pvt\.? Ltd\.? \(Unit ([12J])\)$/i
const allUnits = 'location-all-units'
const displayedDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })

export function worksiteDirectoryDeclared(html) {
  return document(html).nodes(node => node.tag === 'a' && node.attrs.href === CONTACT_URL
    && norm(flow(node)).toLowerCase() === 'contact us').length > 0
}

export function readWorksiteDirectory(html, organization) {
  const doc = document(html)
  const canonical = one(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'worksite directory canonical')
  const page = one(schema(doc).filter(model => model['@type'] === 'WebPage'), 'worksite directory page')
  need(canonical.attrs.href === CONTACT_URL && page.url === CONTACT_URL && page['@id'] === CONTACT_URL
    && page.name === 'Contact Us - ' + BRAND && isDeepStrictEqual(publisher(doc), organization), 'worksite directory publisher differs')

  const sites = []
  for (const wrap of doc.nodes(node => node.tag === 'div' && cls(node, 'elementor-widget-wrap'))) {
    const widgets = wrap.children.filter(child => typeof child !== 'string')
    const headings = widgets.filter(child => child.attrs['data-widget_type'] === 'heading.default')
      .flatMap(child => doc.nodes(node => node.tag === 'h5', child))
    const label = headings.length === 1 ? norm(flow(headings[0])) : ''
    const match = namedUnit.exec(label)
    if (!match) continue
    const blocks = widgets.filter(child => child.attrs['data-widget_type'] === 'text-editor.default')
      .flatMap(child => doc.nodes(node => node.tag === 'p', child))
    const address = norm(flow(one(blocks, 'address beside ' + label)))
    need(/, Trichy\s*[-–]?\s*\d+, India\.$/i.test(address), 'unreviewed worksite address for ' + label)
    const unit = match[1].toUpperCase()
    sites.push({ unit, roleClass: 'location-unit-' + unit.toLowerCase(), address, city: 'Trichy', country: 'India', legalEmployer })
  }
  need(new Set(sites.map(site => site.unit)).size === sites.length, 'duplicate named unit in worksite directory')
  return sites
}

export function readRoleOnsite(declaration) {
  const facts = declaration.doc.nodes(node => node.attrs['data-id'] === 'd7e9c04'
    && node.attrs['data-widget_type'] === 'button.default', declaration.region)
  return facts.length === 1 && /^on\s*-?\s*site$/i.test(norm(flow(facts[0])))
}

export function matchRoleWorksites(model, sites) {
  const classes = model.nativeTaxonomyAssignments?.location?.classNames ?? []
  const named = classes.filter(value => value !== allUnits)
  if (!model.nativeOnsite || !named.length || (classes.includes(allUnits) && named.length !== sites.length)) return []
  const matches = named.map(value => sites.find(site => site.roleClass === value))
  return matches.every(Boolean) ? matches : []
}

export function matchedPostingDate(card, role) {
  if (!card.postedTime) return null
  const day = role.cmsPublicationFields.date.slice(0, 10)
  const date = new Date(day + 'T00:00:00Z')
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === day
    && displayedDate.format(date) === card.postedTime ? day : null
}
