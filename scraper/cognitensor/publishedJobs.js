import { decode, document } from '../../scraper-support/shared/rmkNativePairHtml.js'
import { extractAshbyExperienceRequired } from '../../scraper-support/utils/ashbyExperience.js'
import { extractLinkedinJobCards } from '../../scraper-support/utils/linkedinJobCards.js'

const companyName = 'CogniTensor'
const companyId = '11509078'
const profilePath = '/company/cognitensor'
const boardPath = '/jobs/cognitensor-jobs-worldwide'
const profileBoardControl = 'top-card_top-card-primary-button-top-card-primary-cta'
const roleTrackingKeys = new Set(['position', 'pageNum', 'refId', 'trackingId', 'trk'])
const accountApplyControl = 'public_jobs_contextual-sign-in-modal_ssr-ui-lib-outlet-button'

function need(condition, message) {
  if (!condition) throw Error('CogniTensor native jobs: ' + message)
}

export function readActiveDocument(html) {
  const doc = document(html)
  function prune(node, inherited = false) {
    const style = (node.attrs?.style ?? '').replace(/\/\*[\s\S]*?\*\//g, '')
    node.inactive ||= inherited || /(?:^|;)\s*content-visibility\s*:\s*hidden\s*(?:!important\s*)?(?:;|$)/i.test(style)
    for (const child of node.children) if (typeof child !== 'string') prune(child, node.inactive)
  }
  prune(doc.root)
  return doc
}

function linkedInUrl(value) {
  const url = new URL(value)
  need(url.protocol === 'https:' && /^(?:www|[a-z]{2})\.linkedin\.com$/.test(url.hostname)
    && !url.username && !url.password && !url.port && !url.hash, 'unsafe LinkedIn authority')
  return url
}

function one(nodes, message) {
  need(nodes.length === 1, message)
  return nodes[0]
}

function isEmployer(value) {
  if (!URL.canParse(value)) return false
  const url = linkedInUrl(value)
  return url.pathname.replace(/\/$/, '') === profilePath && [...url.searchParams.keys()].every(key => key === 'trk')
}

function canonical(doc) {
  return one(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'missing or ambiguous canonical URL').attrs.href
}

function toRoleUrl(value, id) {
  const url = linkedInUrl(value)
  need(/^\/jobs\/view\/[a-z0-9-]+-\d+$/.test(url.pathname) && url.pathname.endsWith('-' + id)
    && [...url.searchParams.keys()].every(key => roleTrackingKeys.has(key)), 'role URL identity changed')
  return url
}

export function readDeclaredJobsLink(employer) {
  const links = employer.nodes(node => node.tag === 'a' && node.attrs['data-tracking-control-name'] === profileBoardControl)
  if (!links.length) return null
  const link = one(links, 'ambiguous current employer jobs link')
  const url = linkedInUrl(link.attrs.href)
  need(employer.text(link) === 'See jobs' && url.pathname === boardPath && url.searchParams.getAll('f_C').length === 1
    && url.searchParams.get('f_C') === companyId && url.searchParams.getAll('trk').length <= 1
    && [...url.searchParams.keys()].every(key => key === 'f_C' || key === 'trk'), 'current employer jobs handoff changed')
  return url.href
}

function readBoard(html, url) {
  const doc = readActiveDocument(html)
  const count = one(doc.nodes(node => doc.hasClass(node, 'results-context-header__job-count')), 'missing current inventory count')
  const query = one(doc.nodes(node => doc.hasClass(node, 'results-context-header__query-search')), 'missing employer inventory query')
  const countText = doc.text(count)
  const expectedUrl = new URL(url)
  expectedUrl.search = ''
  need(canonical(doc) === expectedUrl.href && /^\d+$/.test(countText) && Number(countText) > 0 && Number(countText) <= 50
    && doc.text(query).toLowerCase() === 'cognitensor jobs in worldwide'
    && doc.text(doc.root).includes("You've viewed all jobs for this search"), 'publisher scope, terminal marker or bounded count changed')
  const checked = doc.nodes(node => node.tag === 'input' && node.attrs.name === 'f_C' && Object.hasOwn(node.attrs, 'checked'))
  need(checked.length === 1 && checked[0].attrs.value === companyId, 'exact checked employer filter changed')
  const list = one(doc.nodes(node => node.tag === 'ul' && doc.hasClass(node, 'jobs-search__results-list')), 'missing employer card container')
  const raw = doc.nodes(node => doc.hasClass(node, 'job-search-card'), list)
  const cards = extractLinkedinJobCards(doc.outer(list))
  need(cards.length === Number(countText) && raw.length === cards.length
    && new Set(cards.map(card => card.id)).size === cards.length, 'incomplete or duplicate native cards')
  for (const [index, card] of cards.entries()) {
    const employer = one(doc.nodes(node => node.tag === 'a'
      && node.attrs['data-tracking-control-name'] === 'public_jobs_jserp-result_job-search-card-subtitle', raw[index]), 'missing card employer')
    need(raw[index].attrs['data-entity-urn'] === 'urn:li:jobPosting:' + card.id && card.company === companyName
      && doc.text(employer) === companyName && isEmployer(employer.attrs.href) && /^\d{4}-\d{2}-\d{2}$/.test(card.datetime), 'foreign or incomplete role card')
    toRoleUrl(card.href, card.id)
  }
  return cards
}

function publishedDescription(html) {
  const doc = readActiveDocument(html)
  return doc.text(doc.root).normalize('NFKC')
}

function readRole(html, card, now) {
  const doc = readActiveDocument(html)
  const heading = one(doc.nodes(node => node.tag === 'h1' && doc.hasClass(node, 'top-card-layout__title')), 'missing role title')
  const employer = one(doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'topcard__org-name-link')), 'missing role employer')
  const location = doc.nodes(node => node.tag === 'span' && doc.hasClass(node, 'topcard__flavor--bullet')).map(doc.text)
  const source = toRoleUrl(canonical(doc), card.id)
  const requested = toRoleUrl(card.href, card.id)
  need(!source.search && source.origin === requested.origin && source.pathname === requested.pathname
    && doc.text(heading) === card.title && doc.text(employer) === companyName && isEmployer(employer.attrs.href)
    && location.filter(value => value === card.location).length === 1, 'role title, publisher or worksite changed')

  const schemas = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .flatMap(node => { const data = JSON.parse(node.raw); return data['@graph'] ?? data }).filter(row => row['@type'] === 'JobPosting')
  const schema = one(schemas, 'missing or ambiguous native posting')
  const address = schema.jobLocation?.address
  const sites = card.location.split(',').map(text => text.trim())
  need(schema.title === card.title && schema.hiringOrganization?.name === companyName && isEmployer(schema.hiringOrganization.sameAs)
    && schema.jobLocation?.['@type'] === 'Place' && address?.['@type'] === 'PostalAddress'
    && sites.length === 3 && sites.every(Boolean) && sites[2] === 'India' && sites[0] === address.addressLocality
    && (!address.addressRegion || sites[1] === address.addressRegion) && address.addressCountry === 'IN', 'native role worksite or employer is unresolved')

  const posted = Date.parse(schema.datePosted)
  const closes = Date.parse(schema.validThrough)
  need(Number.isFinite(posted) && Number.isFinite(closes) && Number.isFinite(now) && posted <= now && closes > now
    && schema.datePosted.slice(0, 10) === card.datetime && !/no longer accepting applications|this job has expired/i.test(doc.text(doc.root)), 'native role is expired or has conflicting dates')
  const details = one(doc.nodes(node => node.tag === 'div' && doc.hasClass(node, 'show-more-less-html__markup')), 'missing authored description')
  const description = publishedDescription(doc.inner(details))
  need(typeof schema.description === 'string' && description.length > 250
    && description === publishedDescription(decode(schema.description)), 'rendered and native descriptions disagree')

  const apply = one(doc.nodes(node => node.tag === 'button' && node.attrs.id === 'topbar-apply'), 'missing active application control')
  need(doc.text(apply) === 'Apply' && !Object.hasOwn(apply.attrs, 'disabled') && apply.attrs['aria-disabled'] !== 'true'
    && apply.attrs['data-modal'] === 'job-details-subnav-apply-modal'
    && apply.attrs['data-tracking-control-name'] === accountApplyControl, 'active account application control changed')
  const experienceRequired = extractAshbyExperienceRequired({ title: card.title, jobDescription: description })
  return { source: 'cognitensor', company: companyName, sourceEmployerName: companyName, jobId: card.id, nativePostingId: card.id,
    title: card.title, location: card.location, city: sites[0], state: sites[1], country: 'India', nativeJobLocation: schema.jobLocation,
    employmentType: schema.employmentType ?? null, jobDescription: description, experienceRequired, publicExperienceChecked: true,
    sourceUrl: source.href, link: source.href, applyUrl: source.href, applicationRequiresAccount: true,
    postingDate: schema.datePosted, sourcePublishedAt: schema.datePosted, closingDate: schema.validThrough, sourceClosingDateIsExact: true,
    sourceDetailComplete: true, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    scrapedAt: new Date(now).toISOString() }
}

function inventoryFingerprint(cards) {
  return JSON.stringify(cards.map(card => {
    const role = toRoleUrl(card.href, card.id)
    return [card.id, role.origin + role.pathname, card.title, card.company, card.location, card.datetime]
  }))
}

export async function readDeclaredJobs({ url, read, now }) {
  const opening = readBoard(await read(url), url)
  const jobs = []
  for (const card of opening.filter(card => card.location.endsWith(', India'))) {
    jobs.push(readRole(await read(card.href), card, +new Date(now)))
  }
  const facts = { declaredJobsUrl: url, openingRecordCount: opening.length, visitedDetailCount: jobs.length,
    closingRecordCount: null, closingAccess: null }
  try {
    const closing = readBoard(await read(url), url)
    need(inventoryFingerprint(opening) === inventoryFingerprint(closing), 'declared inventory changed during collection')
    facts.closingRecordCount = closing.length
  } catch (error) {
    if (error.failureKind !== 'blocked_or_access_denied') throw error
    facts.closingAccess = { status: error.status, failureKind: error.failureKind, accessChallenge: error.accessChallenge,
      retryDelayMs: error.retryDelayMs ?? null }
  }
  return { jobs, facts }
}
