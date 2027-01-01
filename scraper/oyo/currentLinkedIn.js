import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { extractLinkedinJobCards } from '../../scraper-support/utils/linkedinJobCards.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const profile = 'https://www.linkedin.com/company/oyo-rooms'
const boardOrigin = 'https://www.linkedin.com'
const boardPath = '/jobs/oyo-jobs-worldwide'
const oyoAccountId = '14552221'
const redirectStatuses = new Set([301, 302, 307, 308])
const accessStatuses = new Set([401, 403, 429, 451, 999])

function requireProof(condition, reason) {
  if (!condition) throw new Error(reason)
}

function employerBoard(page) {
  const document = readNativeDocument(page)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const heading = document.nodes(node => node.tag === 'h1' && !node.inert).map(node => document.text(node))
  requireProof(canonical.length === 1 && canonical[0] === profile && heading.length === 1 && heading[0] === 'OYO',
    'The OYO employer profile identity changed')
  const links = document.nodes(node => node.tag === 'a' && !node.inert
    && document.text(node) === 'See jobs' && URL.canParse(node.attrs.href, profile))
  const urls = new Set(links.map(node => new URL(node.attrs.href, profile).href))
  requireProof(urls.size === 1, 'The OYO profile lacks one declared See jobs link')
  const url = new URL([...urls][0])
  const query = url.searchParams
  const companyIds = (query.get('f_C') ?? '').split(',')
  requireProof(url.origin === boardOrigin && url.pathname === boardPath && !url.username && !url.password && !url.hash
    && query.getAll('f_C').length === 1 && query.getAll('trk').length <= 1
    && [...query.keys()].every(key => key === 'f_C' || key === 'trk')
    && companyIds.includes(oyoAccountId) && companyIds.length <= 100 && new Set(companyIds).size === companyIds.length
    && companyIds.every(id => /^[1-9]\d{0,11}$/.test(id)), 'The OYO published employer search scope changed')
  return { url: url.href, companyIds }
}

function boardObservations(html, boardUrl) {
  const document = readNativeDocument(html)
  const queryLabels = document.nodes(node => !node.inert && (node.tag === 'h1'
    || document.hasClass(node, 'results-context-header__query-search'))).map(node => document.text(node))
  requireProof(queryLabels.some(label => /^(?:\d[\d,]*\+?\s+)?OYO Jobs in Worldwide$/i.test(label)),
    'The linked search did not identify the OYO jobs roster')
  const cards = extractLinkedinJobCards(html)
  const employerLinks = new Map(document.nodes(node => !node.inert && document.hasClass(node, 'job-search-card'))
    .map(node => [node.attrs['data-entity-urn'], document.nodes(child => !child.inert
      && document.hasClass(child, 'base-search-card__subtitle'), node)
      .flatMap(subtitle => document.nodes(link => link.tag === 'a' && !link.inert && link.attrs.href, subtitle))
      .map(link => link.attrs.href)]))
  const seen = new Set()
  const exactEmployer = []
  for (const card of cards) {
    requireProof(!seen.has(card.id), 'The linked search repeated a job-card identity')
    seen.add(card.id)
    if (card.company.trim() !== 'OYO' || !URL.canParse(card.href, boardUrl)) continue
    const url = new URL(card.href, boardUrl)
    if (!['https://www.linkedin.com', 'https://in.linkedin.com'].includes(url.origin)
      || url.username || url.password || url.hash
      || !/^\/jobs\/view\/[^/]+-\d+$/.test(url.pathname) || !url.pathname.endsWith('-' + card.id)) continue
    const employers = employerLinks.get('urn:li:jobPosting:' + card.id) ?? []
    if (employers.length !== 1 || !URL.canParse(employers[0], boardUrl)) continue
    const employer = new URL(employers[0], boardUrl)
    if (!['https://www.linkedin.com', 'https://in.linkedin.com'].includes(employer.origin)
      || employer.username || employer.password || !/^\/company\/oyo-rooms\/?$/.test(employer.pathname)) continue
    exactEmployer.push({ id: card.id, title: card.title, locationLabel: card.location,
      publishedDateLabel: card.datetime, sourceUrl: url.origin + url.pathname })
  }
  return { observedCards: cards.length, exactEmployer }
}

export async function runCurrentOyoLinkedIn(config, { fetchImpl = globalThis.fetch, signal,
  now = () => new Date().toISOString() } = {}) {
  signal?.throwIfAborted()
  const deadline = AbortSignal.any([AbortSignal.timeout(60000), ...(signal ? [signal] : [])])
  const receipts = []
  const audit = { source: config.source, firstPartyHandoffVerified: false, profile, searchUrl: null, companyIds: null,
    observedCards: null, exactEmployer: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false, receipts }
  let requestedUrl
  async function read(url, { profileRedirect = false } = {}) {
    requestedUrl = url
    const response = await boundedDeclaredPublicGet(url, { signal: deadline, overflowError: Error('OYO public response exceeds its bound'),
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', headers: { Accept: 'text/html' } }),
    })
    receipts.push({ url, status: response.status })
    requireProof(response.url === url, 'The public response URL changed')
    const headers = new Headers(response.headers)
    if (profileRedirect && redirectStatuses.has(response.status)) {
      requireProof(URL.canParse(headers.get('location'), url) && new URL(headers.get('location'), url).href === profile,
        'The OYO company jobs route redirected outside its reviewed employer profile')
      return read(profile)
    }
    if (response.status !== 200 || isHttpAccessChallenge({ headers, status: response.status })) {
      throw buildHttpError({ status: response.status, url, headers }, url)
    }
    requireProof(/^text\/html\b/i.test(headers.get('content-type') ?? ''), 'The declared jobs surface did not return HTML')
    const bytes = Buffer.from(response.bodyBase64, 'base64')
    requireProof(bytes.length <= 5 * 1024 * 1024, 'The OYO public page exceeds its HTML bound')
    const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    if (activeHead(html).titles.some(title => /^(?:just a moment|attention required|access denied|request blocked|sign in)\b/i.test(title))) {
      throw Object.assign(new Error('The declared public page returned an access interstitial'), { accessChallenge: true, httpStatus: 200 })
    }
    return html
  }
  const inventory = reason => normalizeInventoryEvidence({ status: 'discovery-only',
    surface: audit.searchUrl ?? config.linkedinCareersUrl, firstParty: false,
    listingComplete: false, lifecycleCleanupAllowed: false,
    pagesFetched: receipts.filter(receipt => receipt.status === 200).length, reportedTotal: null, verifiedAt: now(), reason })
  try {
    const home = await read(config.homepageUrl)
    const homepage = readNativeDocument(home)
    const handoffs = homepage.nodes(node => node.tag === 'a' && !node.inert && homepage.text(node) === 'Teams / Careers')
    requireProof(activeHead(home).titles.some(title => /^OYO\b/i.test(title)) && handoffs.length
      && handoffs.every(node => node.attrs.href === config.linkedinCareersUrl), 'The official OYO homepage careers declaration changed')
    audit.firstPartyHandoffVerified = true

    const declared = employerBoard(await read(config.linkedinCareersUrl, { profileRedirect: true }))
    audit.searchUrl = declared.url
    audit.companyIds = declared.companyIds
    Object.assign(audit, boardObservations(await read(declared.url), declared.url))
    const result = attachInventoryEvidence([], inventory('The declared LinkedIn group search provides listing observations. Role details and complete OYO coverage require verification.'))
    if (audit.exactEmployer.length) attachSourceObservationEvidence(result, {
      source: config.source, recordKind: 'vacancy-rows', sourceScopeComplete: false,
      observedRecordCount: audit.exactEmployer.length, observedVacancyCount: audit.exactEmployer.length,
    })
    Object.defineProperty(result, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return result
  } catch (error) {
    signal?.throwIfAborted()
    const blocked = error?.accessChallenge === true || accessStatuses.has(error?.httpStatus)
    const reason = error?.message ?? 'The linked public recruiting response was unavailable'
    throw Object.assign(new Error('OYO recruiting discovery. ' + reason, { cause: error }), {
      code: 'OYO_LINKEDIN_DISCOVERY_GAP', softFailure: true, abortRetries: true, accessChallenge: blocked,
      failureKind: blocked ? 'blocked_or_access_denied' : 'coverage_gap',
      httpStatus: error?.httpStatus, retryDelayMs: error?.retryDelayMs, requestedUrl,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false, inventoryEvidence: inventory(reason),
      nativeCollectionEvidence: audit,
    })
  }
}
