import { isDeepStrictEqual } from 'node:util'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isIndiaJob } from '../../scraper-support/utils/indiaLocationFilter.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { findExplicitNativeClosure } from '../../scraper-support/utils/sourceAvailability.js'
import { sourcePublicationDateFields } from '../../src/utils/jobPublicationDate.js'

export const HOME = 'https://www.iqnext.io/'
export const CAREERS = 'https://www.iqnext.io/careers'
const ORIGIN = new URL(HOME).origin
const SITE_ID = '6ad0b7a101ecfa5780262275'
const HOME_PAGE = '6ad0b7a401ecfa5780262290'
const CAREERS_PAGE = '6b03c15d4711bc09f3d1ce1e'
const ROLE_PAGE = '6ad9bc17ba83aadafc211cc6'
const ROLE_COLLECTION = '6ad9bc16ba83aadafc211c7f'
const ROLE_PATH = /^\/open-roles\/[a-z0-9]+(?:-[a-z0-9]+)*$/
const DATE_FORMAT = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const roleSlugInitializer = [
  "document.addEventListener('DOMContentLoaded', function () {",
  "var field = document.getElementById('role-apply-slug');",
  'if (!field) return;',
  "var slug = location.pathname.replace(/\\/+$/, '').split('/').pop();",
  'field.value = slug;',
  'field.defaultValue = slug;',
  '});',
].join(' ')

function requireNative(condition, message) {
  if (!condition) throw new Error('IQnext verified ' + message)
}

function readSurface(html, canonicalUrl, pageId) {
  const doc = readNativeDocument(html)
  const roots = doc.nodes(node => node.tag === 'html')
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const root = roots[0]?.attrs
  if (roots.length !== 1 || root['data-wf-domain'] !== 'www.iqnext.io' || root['data-wf-site'] !== SITE_ID
    || root['data-wf-page'] !== pageId || canonicals.length !== 1) return null
  const href = canonicals[0].attrs.href
  if (!URL.canParse(href) || new URL(href).href !== canonicalUrl) return null
  const footers = doc.nodes(node => node.tag === 'footer')
  if (footers.length !== 1 || !doc.text(footers[0]).includes('IQnext Tecc Inc.')) return null
  return { doc, root }
}

const hasText = (doc, tag, content) => doc.nodes(node => node.tag === tag && doc.text(node) === content).length === 1

export function hasCurrentHomepageSignal(html) {
  const titles = activeHead(html).titles
  if (titles.length !== 1 || titles[0] !== 'AI Facility Management Software & CMMS for Smart Buildings') return false
  const current = readSurface(html, HOME, HOME_PAGE)
  return !!current && hasText(current.doc, 'h1', 'Monitor, manage, and maintain every building from one platform.')
    && current.doc.nodes(node => node.tag === 'a' && node.attrs.href === '/careers').length > 0
}

function currentCareers(html) {
  const titles = activeHead(html).titles
  if (titles.length !== 1 || titles[0] !== 'Careers | IQnext') return null
  const current = readSurface(html, CAREERS, CAREERS_PAGE)
  return current && hasText(current.doc, 'h1', 'Ship fast. Learn faster. Work with people who push you.') ? current.doc : null
}

export const hasCurrentCareersSignal = html => Boolean(currentCareers(html))

function publicRoleUrl(href) {
  if (!href || !URL.canParse(href, CAREERS)) return null
  const url = new URL(href, CAREERS)
  return url.origin === ORIGIN && !url.username && !url.password && !url.search && !url.hash && ROLE_PATH.test(url.pathname)
    ? url : null
}

function readListings(html) {
  const doc = currentCareers(html)
  requireNative(doc, 'first-party Webflow careers page changed')
  const sections = doc.nodes(node => node.tag === 'section' && node.attrs.id === 'open-roles')
  requireNative(sections.length === 1, 'open roles section changed')
  const [section] = sections
  const reset = doc.nodes(node => node.tag === 'a' && node.attrs['fs-list-element'] === 'clear'
    && doc.hasClass(node, 'iqn-is-active') && doc.text(node) === 'All Roles', section)
  const lists = doc.nodes(node => doc.hasClass(node, 'iqn-open-roles-grid') && doc.hasClass(node, 'w-dyn-items')
    && node.attrs.role === 'list' && node.attrs['fs-list-element'] === 'list', section)
  const pagination = doc.nodes(node => doc.hasClass(node, 'w-pagination-wrapper')
    || doc.hasClass(node, 'w-pagination-next') || Object.hasOwn(node.attrs, 'fs-list-load'), section)
  requireNative(reset.length === 1 && lists.length === 1 && pagination.length === 0,
    'unfiltered open roles collection or pagination changed')

  const rows = doc.nodes(node => node.attrs.role === 'listitem' && doc.hasClass(node, 'w-dyn-item'), lists[0])
  const outsideCheck = doc.nodes(node => node.tag === 'a' && publicRoleUrl(node.attrs.href))
  requireNative(rows.length > 0 && rows.length <= 18 && outsideCheck.length === rows.length,
    'open roles declarations do not match the collection rows')
  const jobs = rows.map(row => {
    const cards = doc.nodes(node => doc.hasClass(node, 'iqn-open-role-card'), row)
    requireNative(cards.length === 1, 'open role card changed')
    const [card] = cards
    const titles = doc.nodes(node => node.tag === 'h3' && doc.hasClass(node, 'iqn-cap-title'), card)
    const teams = doc.nodes(node => doc.hasClass(node, 'iqn-open-role-team') && node.attrs['fs-list-field'] === 'category', card)
    const locations = doc.nodes(node => doc.hasClass(node, 'iqn-open-role-tag'), card)
      .filter(node => doc.nodes(child => child.tag === 'img' && child.attrs.alt === 'Location icon', node).length === 1)
    const links = doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'iqn-open-role-apply') && doc.text(node) === 'Apply', card)
    requireNative([titles, teams, locations, links].every(nodes => nodes.length === 1), 'open role card metadata changed')
    const url = publicRoleUrl(links[0].attrs.href)
    const [title, team, city] = [titles[0], teams[0], locations[0]].map(doc.text)
    requireNative(url && title && team && city, 'open role URL or display metadata is incomplete')
    return { url: url.href, slug: url.pathname.split('/').at(-1), title, team, city }
  })
  requireNative(new Set(jobs.map(job => job.url)).size === jobs.length, 'open role declarations are duplicated')
  return jobs
}

function hasRoleApplication(doc) {
  const triggers = doc.nodes(node => node.tag === 'button' && node.attrs.type === 'button'
    && node.attrs.command === 'show-modal' && node.attrs.commandfor && !Object.hasOwn(node.attrs, 'disabled')
    && node.attrs['aria-disabled'] !== 'true' && doc.text(node) === 'Apply for this role')
  if (triggers.length !== 1) return false
  const dialogId = triggers[0].attrs.commandfor
  const declarations = doc.nodes(node => node.attrs.id === dialogId)
  if (declarations.length !== 1 || declarations[0].tag !== 'dialog' || !doc.hasClass(declarations[0], 'iqn-role-modal')) return false
  const forms = doc.nodes(node => node.tag === 'form' && node.attrs.id === 'wf-form-Career-Form'
    && node.attrs['data-wf-page-id'] === ROLE_PAGE && !Object.hasOwn(node.attrs, 'action'), declarations[0])
  if (forms.length !== 1) return false
  const inputs = doc.nodes(node => node.tag === 'input' && !Object.hasOwn(node.attrs, 'disabled'), forms[0])
  if (!inputs.some(input => input.attrs.name === 'Role-Slug' && input.attrs.id === 'role-apply-slug')
    || !inputs.some(input => input.attrs.type === 'email' && Object.hasOwn(input.attrs, 'required'))
    || !inputs.some(input => input.attrs.type === 'submit')) return false
  const setup = doc.nodes(node => node.tag === 'script' && !node.attrs.src && node.raw.includes('role-apply-slug'))
  return setup.length === 1 && setup[0].raw.replace(/\s+/g, ' ').trim() === roleSlugInitializer
}

function readRole(html, row) {
  const current = readSurface(html, row.url, ROLE_PAGE)
  requireNative(current && current.root['data-wf-collection'] === ROLE_COLLECTION
    && current.root['data-wf-item-slug'] === row.slug, 'role canonical or CMS identity changed')
  const { doc } = current
  const titles = doc.nodes(node => node.tag === 'h1' && doc.hasClass(node, 'iqn-job-title'))
  const groups = doc.nodes(node => doc.hasClass(node, 'iqn-job-meta'))
  requireNative(titles.length === 1 && doc.text(titles[0]) === row.title && groups.length === 1,
    'role title or metadata no longer matches the board')
  const blocks = doc.nodes(node => doc.hasClass(node, 'iqn-job-meta-item'), groups[0])
  const withIcon = icon => blocks.filter(node => doc.nodes(child => child.tag === 'img' && child.attrs.alt === icon, node).length === 1)
  const locations = withIcon('Location icon')
  const experience = withIcon('Light bulb icon')
  const postingLabels = blocks.map(doc.text).filter(text => /^Posted /.test(text))
  requireNative(locations.length === 1 && doc.text(locations[0]) === row.city && postingLabels.length === 1,
    'role location or publication date no longer matches the reviewed shape')
  const dateText = postingLabels[0].slice('Posted '.length)
  const date = new Date(dateText + ' UTC')
  requireNative(Number.isFinite(+date) && DATE_FORMAT.format(date) === dateText, 'role publication date is invalid')
  const descriptions = doc.nodes(node => doc.hasClass(node, 'iqn-job-rich-text') && doc.hasClass(node, 'w-richtext'))
  requireNative(descriptions.length === 1, 'role criteria container changed')
  const criteria = doc.nodes(node => ['h2', 'h3', 'p', 'li'].includes(node.tag), descriptions[0]).map(doc.text).filter(Boolean)
  requireNative(criteria.includes('Responsibilities') && criteria.includes('What you should have') && criteria.length >= 10,
    'role criteria no longer include the reviewed responsibilities and qualifications')
  const city = row.city.replace(/,\s*India$/i, '')
  return {
    city,
    isIndia: isIndiaJob({ location: row.city }),
    experienceRequired: experience.length === 1 ? doc.text(experience[0]) : null,
    jobDescription: criteria.join('\n'),
    closed: Boolean(findExplicitNativeClosure(criteria)),
    date,
    applicationDeclared: hasRoleApplication(doc),
  }
}

export async function collectCurrentNativeRoles({ openingHtml, get, now, source, company }) {
  const opening = readListings(openingHtml)
  const jobs = [], observations = []
  for (const row of opening) {
    const detail = readRole(await get(row.url), row)
    observations.push({
      title: row.title, city: row.city, sourceUrl: row.url, country: detail.isIndia ? 'India' : null,
      applicationDeclared: detail.applicationDeclared, closed: detail.closed,
    })
    if (!detail.applicationDeclared || !detail.isIndia || detail.closed) continue
    jobs.push({
      source, company, title: row.title, city: detail.city, country: 'India', location: detail.city + ', India',
      department: row.team, jobId: row.slug, nativePostingId: row.slug, employmentType: /\bintern\b/i.test(row.title) ? 'Internship' : null,
      experienceRequired: detail.experienceRequired, jobDescription: detail.jobDescription, ...sourcePublicationDateFields(detail.date),
      sourceUrl: row.url, link: row.url, applyUrl: row.url, scrapedAt: now(),
      sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })
  }
  const closing = readListings(await get(CAREERS))
  requireNative(isDeepStrictEqual(opening, closing), 'open roles collection changed before closing verification')
  requireNative(hasCurrentHomepageSignal(await get(HOME)), 'homepage changed before closing verification')
  attachInventoryEvidence(jobs, {
    status: 'coverage-gap', surface: CAREERS, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
    pagesFetched: 2, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(),
    reason: 'IQnext current open roles collection reconciled; company-wide vacancy scope is unknown',
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    closingListingMatches: true, configuredRoleRows: opening.length, companyScopeComplete: false,
    applicationInteractions: 0, lifecycleCleanupAllowed: false, observations,
  } })
  return jobs
}
