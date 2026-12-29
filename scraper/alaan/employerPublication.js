import { decodeHTML } from 'entities'

import { buildPublishableJobPostedAtCutoff } from '../../src/utils/jobLifecycle.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

export const PROFILE_URL = 'https://www.linkedin.com/company/alaanpay/'
const PROFILE_PATH = '/company/alaanpay'
const ORGANIZATION = '79116635'
const BOARD_PATH = '/jobs/alaan-jobs-worldwide'
const JOBS_CONTROL = 'top-card_top-card-primary-button-top-card-primary-cta'
const APPLY_CONTROL = 'public_jobs_contextual-sign-in-modal_ssr-ui-lib-outlet-button'
const ROLE_TRACKING = new Set(['position', 'pageNum', 'refId', 'trackingId', 'trk'])
const organizationHosts = new Set(['www.linkedin.com', 'in.linkedin.com', 'ae.linkedin.com'])

function requirePublisher(condition, message) {
  if (!condition) throw Error(`Alaan employer publication: ${message}`)
}

function linkedInUrl(value) {
  if (!value || !URL.canParse(value)) return null
  const url = new URL(value)
  return url.protocol === 'https:' && organizationHosts.has(url.hostname) && !url.port
    && !url.username && !url.password && !url.hash ? url : null
}

function employerLink(value) {
  const url = linkedInUrl(value)
  return url?.pathname.replace(/\/$/, '') === PROFILE_PATH && [...url.searchParams.keys()].every(key => key === 'trk')
}

const canonical = doc => doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
const text = (doc, node) => decodeHTML(doc.text(node)).replace(/\s+/g, ' ').trim()

export function declaredEmployer(doc, careersUrl) {
  const anchors = doc.nodes(node => node.tag === 'a' && node.attrs.href === PROFILE_URL)
  if (!anchors.length) return null
  const pages = canonical(doc)
  requirePublisher(pages.length === 1 && pages[0] === careersUrl, 'corporate careers canonical changed')
  return PROFILE_URL
}

export function readEmployerListing(html) {
  const doc = readNativeDocument(html)
  const roots = canonical(doc)
  requirePublisher(roots.length === 1 && employerLink(roots[0]), 'organization canonical changed')
  requirePublisher(doc.nodes(node => node.tag === 'h1' && text(doc, node) === 'Alaan').length === 1
    && doc.nodes(node => node.attrs['data-semaphore-content-urn'] === `urn:li:organization:${ORGANIZATION}`).length > 0,
  'organization identity changed')
  const reciprocal = doc.nodes(node => node.tag === 'a' && node.attrs.href).some(node => {
    const href = node.attrs.href
    if (/^https?:\/\/(?:www\.)?alaan\.com\/?$/i.test(href)) return true
    const url = linkedInUrl(href)
    return url?.pathname === '/redir/redirect' && url.searchParams.getAll('url').length === 1
      && /^https?:\/\/(?:www\.)?alaan\.com\/?$/i.test(url.searchParams.get('url'))
  })
  requirePublisher(reciprocal, 'reciprocal website missing')
  const jobs = doc.nodes(node => node.tag === 'a' && node.attrs['data-tracking-control-name'] === JOBS_CONTROL)
  requirePublisher(jobs.length === 1, 'unique employer jobs declaration missing')
  const url = linkedInUrl(jobs[0].attrs.href)
  requirePublisher(url?.hostname === 'www.linkedin.com' && url.pathname === BOARD_PATH
    && url.searchParams.getAll('f_C').length === 1 && url.searchParams.get('f_C') === ORGANIZATION
    && url.searchParams.getAll('trk').length <= 1 && [...url.searchParams.keys()].every(key => key === 'f_C' || key === 'trk'),
  'employer jobs destination changed')
  return url.href
}

function roleUrl(value, id) {
  const url = linkedInUrl(value)
  if (!url || !/^\/jobs\/view\/(?:[a-z0-9-]|%[a-f0-9]{2})+-\d+$/i.test(url.pathname)
    || !url.pathname.endsWith('-' + id) || [...url.searchParams.keys()].some(key => !ROLE_TRACKING.has(key))) return null
  url.search = ''
  return url.href
}

function cardField(doc, root, className) {
  const nodes = doc.nodes(node => doc.hasClass(node, className), root)
  return nodes.length === 1 ? nodes[0] : null
}

export function readAlaanListing(html) {
  const doc = readNativeDocument(html)
  const countNode = cardField(doc, undefined, 'results-context-header__job-count')
  const headingNode = cardField(doc, undefined, 'results-context-header__query-search')
  const reported = countNode && text(doc, countNode)
  const roots = doc.nodes(node => node.tag === 'ul' && doc.hasClass(node, 'jobs-search__results-list'))
  requirePublisher(/^\d{1,3}$/.test(reported) && Number(reported) > 0 && Number(reported) <= 100
    && headingNode && text(doc, headingNode) === 'Alaan Jobs in Worldwide' && roots.length === 1,
  'employer listing heading, count or active list changed')
  const cards = doc.nodes(node => doc.hasClass(node, 'job-search-card'), roots[0]).map(node => {
    const id = /^urn:li:jobPosting:(\d+)$/.exec(node.attrs['data-entity-urn'] ?? '')?.[1]
    const name = cardField(doc, node, 'base-search-card__subtitle')
    const employers = name ? doc.nodes(item => item.tag === 'a' && employerLink(item.attrs.href), name) : []
    const title = cardField(doc, node, 'base-search-card__title')
    const location = cardField(doc, node, 'job-search-card__location')
    const dates = doc.nodes(item => item.tag === 'time', node)
    requirePublisher(id && name && employers.length === 1 && text(doc, name) === 'Alaan' && title && location,
      'incomplete or foreign listing card')
    return { id, title: text(doc, title), location: text(doc, location),
      url: roleUrl(cardField(doc, node, 'base-card__full-link')?.attrs.href, id),
      postingDate: dates.length === 1 && /^\d{4}-\d{2}-\d{2}$/.test(dates[0].attrs.datetime) ? dates[0].attrs.datetime : null }
  })
  requirePublisher(new Set(cards.map(card => card.id)).size === cards.length && cards.length > 0
    && cards.length <= Number(reported), 'duplicate or conflicting employer cards')
  const indiaCards = cards.filter(card => /^[^,]+, [^,]+, India$/.test(card.location))
  const completeDisplay = cards.length === Number(reported)
    && doc.nodes(node => node.tag === 'p' && /^you.ve viewed all jobs for this search\.?$/i.test(text(doc, node))).length > 0
  return { reportedCards: Number(reported), cards, indiaCards, completeDisplay }
}

export function candidateIndiaCards(listing, now) {
  const cutoff = buildPublishableJobPostedAtCutoff(now).toISOString().slice(0, 10)
  return listing.indiaCards.filter(card => card.url && card.postingDate && card.postingDate >= cutoff && card.postingDate <= now.slice(0, 10))
    .sort((left, right) => right.postingDate.localeCompare(left.postingDate) || left.id.localeCompare(right.id))
}

export function readAlaanRole(html, card, now) {
  const doc = readNativeDocument(html)
  const roots = canonical(doc)
  const title = cardField(doc, undefined, 'top-card-layout__title')
  const location = doc.nodes(node => doc.hasClass(node, 'topcard__flavor--bullet') && text(doc, node) === card.location)
  const employer = cardField(doc, undefined, 'topcard__org-name-link')
  requirePublisher(roots.length === 1 && roleUrl(roots[0], card.id) === card.url && title?.tag === 'h1'
    && text(doc, title) === card.title && location.length === 1 && employerLink(employer?.attrs.href) && text(doc, employer) === 'Alaan',
  'role identity or published location changed')

  const descriptions = doc.nodes(node => node.tag === 'div' && doc.hasClass(node, 'show-more-less-html__markup'))
  const schemas = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').flatMap(node => {
    const value = JSON.parse(node.raw)
    return value?.['@graph'] ?? value
  }).filter(value => value?.['@type'] === 'JobPosting')
  requirePublisher(schemas.length === 1 && descriptions.length === 1, 'authored role description or native detail missing')
  const posting = schemas[0]
  const [city, state] = card.location.split(', ')
  const address = posting.jobLocation?.address
  requirePublisher(posting.title === card.title && posting.hiringOrganization?.name === 'Alaan'
    && employerLink(posting.hiringOrganization.sameAs) && address?.addressCountry === 'IN'
    && address.addressLocality === city && (!address.addressRegion || address.addressRegion === state), 'explicit native India geography changed')
  const posted = Date.parse(posting.datePosted)
  const ends = Date.parse(posting.validThrough)
  const checked = Date.parse(now)
  requirePublisher(Number.isFinite(posted) && posted <= checked && posting.datePosted.slice(0, 10) === card.postingDate
    && Number.isFinite(ends) && ends > checked, 'reliable current publication and closing dates missing')
  requirePublisher(!doc.nodes(node => ['p', 'div', 'span'].includes(node.tag)
    && /^(?:no longer accepting applications\.?|this job has expired\.?)$/i.test(text(doc, node))).length, 'role explicitly closed')
  const description = text(doc, descriptions[0])
  const authored = typeof posting.description === 'string'
    && readNativeDocument(decodeHTML(posting.description))
  requirePublisher(authored && description.length > 250 && description.normalize('NFKC')
    === text(authored, authored.nodes(node => node.tag === 'root')[0]).normalize('NFKC'), 'visible and native role description disagree')
  const apply = doc.nodes(node => node.tag === 'button' && node.attrs.id === 'topbar-apply')
  requirePublisher(apply.length === 1 && text(doc, apply[0]) === 'Apply' && !Object.hasOwn(apply[0].attrs, 'disabled')
    && apply[0].attrs['aria-disabled'] !== 'true' && apply[0].attrs['data-modal'] === 'job-details-subnav-apply-modal'
    && apply[0].attrs['data-tracking-control-name'] === APPLY_CONTROL, 'current account-required application control missing')

  return { source: 'alaan', company: 'Alaan', jobId: card.id, title: card.title, location: card.location, city, state,
    country: 'India', countryCode: 'IN', nativeJobLocation: posting.jobLocation, jobDescription: description,
    employmentType: posting.employmentType ?? null, postingDate: posting.datePosted, sourcePublishedAt: posting.datePosted,
    closingDate: posting.validThrough, sourceClosingDateIsExact: true, sourceUrl: card.url, link: card.url, applyUrl: card.url,
    applicationRequiresAccount: true, externalApplicationDestinationVerified: false, scrapedAt: now,
    sourceDetailComplete: true, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
}
