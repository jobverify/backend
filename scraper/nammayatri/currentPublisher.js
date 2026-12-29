import { nativeCountryName, nativeDate } from '../../scraper-support/shared/nativeJobPosting.js'
import { decode, document } from '../../scraper-support/shared/rmkNativePairHtml.js'
import { activeHead } from '../../scraper-support/utils/activeNativeHtml.js'

export const CURRENT_HOME_COMPONENT = '/HomeRoute.bs.28acc376.js'
export const CURRENT_HOME_CLIENT_SHA256 = 'fdc618124f868cd4b33245969d2c30287083fd2c27b43de253c19710a4ce62a8'
export const CURRENT_HOME_LAYOUT = 'https://nammayatri.in/chunks/HomeLayout.bs.a9147525.js'
export const CURRENT_HOME_LAYOUT_SHA256 = '320b75f426e90e2d570b6129d1d948760490a30abce05ea54671cca8b45f9409'
export const CURRENT_EMPLOYER_URL = 'https://www.linkedin.com/company/nammayatri/'
const COMPANY = 'Namma Yatri'
const ORGANIZATION_ID = '91666279'
const BOARD_PATH = '/jobs/namma-yatri-jobs-worldwide'
const EMPLOYER_PATH = '/company/nammayatri'
const APPLY_MODAL = 'public_jobs_contextual-sign-in-modal_ssr-ui-lib-outlet-button'
const TRACKING = new Set(['position', 'pageNum', 'refId', 'trackingId', 'trk'])
const employmentTypes = { FULL_TIME: 'Full-time', PART_TIME: 'Part-time', INTERN: 'Internship', CONTRACTOR: 'Contract' }

function need(condition, reason) {
  if (!condition) throw Error(`Namma Yatri current publisher: ${reason}`)
}

function active(html) {
  const page = document(html)
  function prune(node, hidden = false) {
    node.inactive ||= hidden || /(?:^|;)\s*content-visibility\s*:\s*hidden\s*(?:!important\s*)?(?:;|$)/i.test((node.attrs.style ?? '').replace(/\/\*[\s\S]*?\*\//g, ''))
    for (const child of node.children) if (typeof child !== 'string') prune(child, node.inactive)
  }
  prune(page.root)
  return page
}

export function qualifyCurrentNammaYatriShell(page, html) {
  const candidates = page.nodes(node => node.tag === 'astro-island' && node.attrs['component-url'] === CURRENT_HOME_COMPONENT)
  if (!candidates.length) return false
  const { titles } = activeHead(html)
  need(candidates.length === 1 && titles.length === 1 && titles[0] === 'Namma Yatri | Home', 'exact home shell identity changed')
  const profile = candidates[0].attrs
  need(profile['component-export'] === 'default' && profile['renderer-url'] === '/client.26d08bb0.js' && profile.client === 'only'
    && JSON.stringify(JSON.parse(profile.props)) === '{"tabName":[0,"homePage"]}', 'active home renderer binding changed')
  return true
}

function linkedIn(value) {
  if (!value || !URL.canParse(value)) return null
  const url = new URL(value)
  return ['in.linkedin.com', 'www.linkedin.com'].includes(url.hostname) && url.protocol === 'https:'
    && !url.username && !url.password && !url.port && !url.hash ? url : null
}

function exactEmployer(value) {
  const url = linkedIn(value)
  return url?.pathname.replace(/\/$/, '') === EMPLOYER_PATH && [...url.searchParams.keys()].every(key => key === 'trk')
}

function roleUrl(value, id) {
  const url = linkedIn(value)
  need(url && /^\/jobs\/view\/[a-z0-9-]+-\d+$/.test(url.pathname) && url.pathname.endsWith('-' + id)
    && [...url.searchParams.keys()].every(key => TRACKING.has(key)), 'individual role URL changed')
  url.search = ''
  return url.href
}

const canonicals = page => page.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
const field = (page, name, within) => {
  const records = page.nodes(node => page.hasClass(node, name), within)
  need(records.length === 1, `missing or ambiguous ${name}`)
  return records[0]
}
const schemas = page => page.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').flatMap(node => {
  const value = JSON.parse(node.raw)
  return value?.['@graph'] ?? value
})

export function readCurrentNammaEmployer(html, now) {
  const page = active(html)
  const canonical = canonicals(page)
  need(canonical.length === 1 && exactEmployer(canonical[0])
    && page.nodes(node => node.tag === 'h1' && page.text(node) === COMPANY).length === 1
    && page.nodes(node => node.attrs['data-semaphore-content-urn'] === 'urn:li:organization:' + ORGANIZATION_ID).length === 1,
  'current native employer identity changed')
  const sites = page.nodes(node => node.tag === 'a' && node.attrs['data-tracking-control-name'] === 'about_website')
  need(sites.some(node => {
    const redirect = linkedIn(node.attrs.href)
    if (redirect?.origin !== 'https://www.linkedin.com' || redirect.pathname !== '/redir/redirect') return false
    const target = redirect.searchParams.get('url')
    return redirect.searchParams.getAll('url').length === 1 && URL.canParse(target)
      && ['https://www.nammayatri.in/', 'https://nammayatri.in/'].includes(new URL(target).href)
  }), 'reciprocal current corporate website missing')
  const declarations = page.nodes(node => node.tag === 'a' && page.text(node) === 'See jobs'
    && node.attrs['data-tracking-control-name'] === 'top-card_top-card-primary-button-top-card-primary-cta')
  need(declarations.length === 1, 'unique active employer jobs link missing')
  const board = linkedIn(declarations[0].attrs.href)
  need(board?.origin === 'https://www.linkedin.com' && board.pathname === BOARD_PATH
    && board.searchParams.getAll('f_C').length === 1 && board.searchParams.get('f_C') === ORGANIZATION_ID
    && board.searchParams.getAll('trk').length <= 1 && [...board.searchParams.keys()].every(key => ['f_C','trk'].includes(key)),
  'native employer jobs declaration changed')

  const social = new Map()
  for (const post of schemas(page).filter(entry => entry?.['@type'] === 'SocialMediaPosting')) {
    if (post.author?.name !== COMPANY || !exactEmployer(post.author?.url)) continue
    const activity = post.url?.match(/activity-(\d+)-/)?.[1]
    if (!activity || post.mainEntityOfPage !== post.url) continue
    const cards = page.nodes(node => node.tag === 'article' && node.attrs['data-activity-urn'] === 'urn:li:activity:' + activity)
    if (cards.length !== 1) continue
    const declared = page.nodes(node => node.tag === 'a' && /\/jobs\/view\//.test(node.attrs.href ?? ''), cards[0])
    if (!declared.length) continue
    const date = nativeDate(post.datePublished, { required: true })
    if (Date.parse(date.iso) > Date.parse(now)) continue
    for (const node of declared) {
      const id = linkedIn(node.attrs.href)?.pathname.match(/-(\d+)$/)?.[1]
      if (!id || !/^[a-z0-9-]+$/i.test(linkedIn(node.attrs.href).pathname.split('/').at(-1))) continue
      const earlier = social.get(id)
      if (!earlier || Date.parse(date.iso) < Date.parse(earlier.date.iso)) social.set(id, { date, title: decode(post.headline ?? '').trim() })
    }
  }
  return { url: board.href, social }
}

export function readCurrentNammaBoard(html, now) {
  const page = active(html)
  const canonical = canonicals(page)
  const expected = `https://www.linkedin.com${BOARD_PATH}`
  const heading = page.text(field(page, 'results-context-header__query-search'))
  const countLabel = page.text(field(page, 'results-context-header__job-count'))
  const count = Number(countLabel)
  need(canonical.length === 1 && canonical[0] === expected && heading === 'Namma Yatri Jobs in Worldwide'
    && /^\d{1,3}$/.test(countLabel) && count > 0 && count <= 100, 'current board canonical, scope or count changed')
  const filters = page.nodes(node => node.tag === 'input' && node.attrs.name === 'f_C' && Object.hasOwn(node.attrs, 'checked'))
  need(filters.length === 1 && filters[0].attrs.value === ORGANIZATION_ID, 'current checked employer filter changed')
  const list = field(page, 'jobs-search__results-list')
  const nodes = page.nodes(node => page.hasClass(node, 'job-search-card'), list)
  need(nodes.length > 0 && nodes.length <= count, 'reported and observed employer cards disagree')
  const ids = new Set()
  const cards = nodes.map(node => {
    const id = /^urn:li:jobPosting:(\d+)$/.exec(node.attrs['data-entity-urn'] ?? '')?.[1]
    const employer = field(page, 'base-search-card__subtitle', node)
    need(id && !ids.has(id) && page.text(employer) === COMPANY
      && page.nodes(link => link.tag === 'a' && exactEmployer(link.attrs.href), employer).length === 1, 'duplicate or foreign current employer card')
    ids.add(id)
    const title = page.text(field(page, 'base-search-card__title', node))
    const location = page.text(field(page, 'job-search-card__location', node))
    const date = page.nodes(item => item.tag === 'time', node)
    const listingDate = date.length === 1 ? date[0].attrs.datetime : null
    need(title && location && /^\d{4}-\d{2}-\d{2}$/.test(listingDate ?? '') && Date.parse(nativeDate(listingDate, { required: true }).iso) <= Date.parse(now),
      'current title, worksite or listing day missing')
    return { id, title, location, listingDate, url: roleUrl(field(page, 'base-card__full-link', node).attrs.href, id) }
  })
  const completeDisplay = cards.length === count && /You've viewed all jobs for this search/i.test(page.text(page.root))
  return { count, cards, completeDisplay }
}

export function readCurrentNammaRole(html, card, social, now) {
  const page = active(html)
  const canonical = canonicals(page)
  const title = page.text(field(page, 'top-card-layout__title'))
  const employer = field(page, 'topcard__org-name-link')
  const worksite = page.nodes(node => page.hasClass(node, 'topcard__flavor') && page.hasClass(node, 'topcard__flavor--bullet'))
  need(canonical.length === 1 && roleUrl(canonical[0], card.id) === card.url && title === card.title
    && page.text(employer) === COMPANY && exactEmployer(employer.attrs.href) && worksite.length === 1 && page.text(worksite[0]) === card.location,
  'current role title, exact employer, location or canonical disagrees')
  const posts = schemas(page).filter(row => row?.['@type'] === 'JobPosting')
  need(posts.length === 1, 'current authored role model missing or ambiguous')
  const post = posts[0]
  const address = post.jobLocation?.address
  const [city, region, label, ...extra] = card.location.split(',').map(part => part.trim())
  need(decode(post.title).trim() === card.title && post.hiringOrganization?.name === COMPANY && exactEmployer(post.hiringOrganization.sameAs)
    && post.identifier?.name === COMPANY && (post.identifier.value == null || String(post.identifier.value) === card.id)
    && post.jobLocation?.['@type'] === 'Place' && address?.['@type'] === 'PostalAddress' && address.addressLocality === city
    && (!address.addressRegion || address.addressRegion === region) && city && region && !extra.length && label === 'India'
    && nativeCountryName(address.addressCountry) === 'India' && post.applicantLocationRequirements == null && post.jobLocationType == null,
  'current native role issuer or explicit India worksite disagrees')
  const posted = nativeDate(post.datePosted, { required: true })
  const closes = nativeDate(post.validThrough, { required: true })
  const text = page.text(page.root)
  need(posted.iso.slice(0, 10) === card.listingDate && Date.parse(posted.iso) <= Date.parse(now) && closes.exact
    && Date.parse(closes.iso) > Date.parse(now) && !/No longer accepting applications|This job has expired|provided by apna\.co/i.test(text),
  'current publication day, expiry or role status disagrees')
  const authored = field(page, 'show-more-less-html__markup')
  const description = page.text(authored)
  const nativeDescription = typeof post.description === 'string' && active(decode(post.description))
  need(nativeDescription && description.length > 250 && description.normalize('NFKC') === nativeDescription.text(nativeDescription.root).normalize('NFKC'),
    'current native and rendered role descriptions disagree')
  const applications = page.nodes(node => node.tag === 'button' && node.attrs.id === 'topbar-apply')
  need(applications.length === 1 && page.text(applications[0]) === 'Apply' && applications[0].attrs['data-modal'] === 'job-details-subnav-apply-modal'
    && applications[0].attrs['data-tracking-control-name'] === APPLY_MODAL && !Object.hasOwn(applications[0].attrs, 'disabled')
    && applications[0].attrs['aria-disabled'] !== 'true', 'current enabled account application control missing')
  const login = page.nodes(node => node.tag === 'a' && node.attrs['data-tracking-control-name'] === 'public_jobs_nav-header-signin')
  need(login.some(node => {
    const target = linkedIn(node.attrs.href)
    if (target?.origin !== 'https://www.linkedin.com' || target.pathname !== '/login' || target.searchParams.getAll('session_redirect').length !== 1) return false
    try { return roleUrl(target.searchParams.get('session_redirect'), card.id) === card.url } catch { return false }
  }), 'account application handoff does not identify the exact role')
  const socialDate = social?.title === card.title && social.date ? social.date : null
  const publication = socialDate && Date.parse(socialDate.iso) < Date.parse(posted.iso) ? socialDate.iso : posted.iso
  return { source: 'nammayatri', company: COMPANY, sourceEmployerName: COMPANY, nativeEmployerOrganizationId: ORGANIZATION_ID,
    jobId: card.id, requisitionId: card.id, title: card.title, location: card.location, city, region, country: 'India', countryCode: 'IN',
    nativeListingPublicationDate: card.listingDate, nativeEmployerSocialPublicationDate: socialDate?.iso ?? null,
    nativeDetailPublicationDate: posted.iso, postingDate: publication, sourcePublishedAt: publication,
    closingDate: closes.iso, sourceClosingDateIsExact: true, jobDescription: description, sourceDescription: description,
    employmentType: employmentTypes[post.employmentType] ?? null, sourceUrl: card.url, applyUrl: card.url, link: card.url,
    activeApplyVerified: true, applicationRequiresAccount: true, externalApplicationDestinationVerified: false,
    sourceDetailComplete: true, sourceDetailStatus: 'complete', sourceListingComplete: false, sourceScopeComplete: false,
    lifecycleCleanupAllowed: false, scrapedAt: now }
}

export async function collectCurrentNammaYatri({ read, now }) {
  const instant = new Date(typeof now === 'function' ? now() : now).toISOString()
  const { url, social } = readCurrentNammaEmployer(await read(CURRENT_EMPLOYER_URL), instant)
  const opening = readCurrentNammaBoard(await read(url), instant)
  const reasons = [], jobs = []
  let terminal, visited = 0
  for (const card of opening.cards.filter(row => /, India$/.test(row.location)).slice(0, 20)) {
    let page
    try { page = await read(card.url) } catch (error) {
      if ([404, 410].includes(error.status)) { reasons.push({ id: card.id, reason: error.message }); continue }
      if (error.failureKind !== 'blocked_or_access_denied') throw error
      terminal = error
      break
    }
    visited++
    try { jobs.push(readCurrentNammaRole(page, card, social.get(card.id), instant)) }
    catch (error) { reasons.push({ id: card.id, reason: error.message }) }
  }
  let closingMatched = false
  if (!terminal) {
    try {
      const closing = readCurrentNammaBoard(await read(url), instant)
      need(JSON.stringify(closing) === JSON.stringify(opening), 'current employer roster changed between reads')
      closingMatched = true
    } catch (error) {
      if (error.failureKind !== 'blocked_or_access_denied') throw error
      terminal = error
    }
  }
  const facts = { declaredBoardUrl: url, publishedBoardCount: opening.count, nativeRecordCount: opening.cards.length,
    observedIndiaCards: opening.cards.filter(card => /, India$/.test(card.location)).length, postedRoleIds: opening.cards.map(card => card.id),
    visitedDetailCount: visited, independentlyQualifiedDetails: jobs.length, matchedClosingRoster: closingMatched,
    publisherRosterComplete: opening.completeDisplay && closingMatched, pendingDetailReasons: reasons,
    companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
    terminalAccess: terminal ? { status: terminal.status, requestUrl: terminal.requestUrl, accessChallenge: terminal.accessChallenge } : null }
  if (!jobs.length && terminal) throw Object.assign(terminal, { publisherFacts: facts })
  return { jobs, facts, firstParty: false, surface: url,
    reason: 'The verified employer publication supports independently qualified India roles. The wider employer inventory remains unknown.'
      + (terminal ? ` The exact public route returned HTTP ${terminal.status} and halted acquisition.` : '') }
}
