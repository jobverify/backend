import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, activeIframeDeclarations, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'indegene'
export const CAREERS_ROOT = 'https://careers.indegene.com/'
export const PUBLIC_SEARCH = `${CAREERS_ROOT}search/`
export const CORPORATE_CAREERS = 'https://www.indegene.com/careers'
export const CORPORATE_OPEN_ROLES = `${PUBLIC_SEARCH}?q=&locationsearch=&`
const FUTURE_INTEREST = 'https://career44.sapsf.com/career'
const PUBLISHER = {
  [CAREERS_ROOT]: { title: 'Indegene | Careers', canonicals: [] },
  [PUBLIC_SEARCH]: { title: 'Indegene Private limited Jobs', canonicals: [PUBLIC_SEARCH] },
  [CORPORATE_CAREERS]: { title: 'Careers | Indegene', canonicals: [CORPORATE_CAREERS] },
  [CORPORATE_OPEN_ROLES]: { title: 'Indegene Private limited Jobs', canonicals: [PUBLIC_SEARCH, CORPORATE_OPEN_ROLES] },
}
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i
const JOB_DETAIL = /^\/job\/[^/]+\/\d+\/?$/i
const RECRUITMENT = /\b(?:careers?|jobs?|vacanc(?:y|ies)|job openings?|open positions|open roles|apply now|join our team|work with us|career opportunities)\b/i
const RESULTS = /(?:results?\s+\d+\s*(?:[-–]|to)\s*\d+\s+of\s+\d+|\b\d+\s+jobs?\s+found|no jobs? (?:found|available))/i

const publisherGap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE,
  code: 'INDEGENE_PUBLIC_PUBLISHER_GAP',
  failureKind: 'surface_drift_or_fail_closed',
  sourceScopeComplete: false,
  ...fields,
})

function inspectPublisher(html, url) {
  if (ACCESS_PAGE.test(html)) {
    throw publisherGap('Indegene public publisher returned an HTTP 200 access challenge', {
      status: 200, httpStatus: 200, requestedUrl: url, responseUrl: url,
      accessChallenge: true, failureKind: 'blocked_or_access_denied',
    })
  }

  const { titles, metas } = activeHead(html)
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
    .map(node => node.attrs.href)
  const expected = PUBLISHER[url]
  const canonicalMatches = expected.canonicals.length
    ? canonical.length === 1 && expected.canonicals.includes(canonical[0])
    : canonical.length === 0
  const corporate = url === CORPORATE_CAREERS
  if (titles.length !== 1 || titles[0] !== expected.title || !canonicalMatches
    || corporate && !metas.some(meta => meta.property === 'og:site_name' && meta.content === 'Indegene')) {
    throw publisherGap('Indegene public publisher identity changed', { requestedUrl: url })
  }

  const links = doc.nodes(node => node.tag === 'a' && node.attrs.href && !node.attrs.href.startsWith('#') && URL.canParse(node.attrs.href, url))
    .map(node => ({ target: new URL(node.attrs.href, url), label: doc.text(node) }))
    .filter(({ target }) => ['http:', 'https:'].includes(target.protocol))
  const searchDeclared = links.some(({ target, label }) => target.href === PUBLIC_SEARCH && /\bjob search\b/i.test(label))
  const corporateDeclared = links.some(({ target, label }) => target.href === CORPORATE_CAREERS && /^careers$/i.test(label))
  const openRolesDeclared = links.some(({ target, label }) => target.href === CORPORATE_OPEN_ROLES
    && /^Explore Open Roles(?: Explore Open Roles)?$/i.test(label))
  if (url === CAREERS_ROOT && !searchDeclared || !corporate && !corporateDeclared || corporate && !openRolesDeclared) {
    throw publisherGap('Indegene public recruiting declaration changed', { requestedUrl: url })
  }

  const nativeOrigin = new URL(CAREERS_ROOT).origin
  const futureInterest = (target, label) => !target.username && !target.password && !target.hash
    && `${target.origin}${target.pathname}` === FUTURE_INTEREST
    && target.searchParams.getAll('company').length === 1 && target.searchParams.get('company') === 'indegenepr'
    && label === 'Click for Future Jobs'
  const unexpectedLink = (target, label) => !Object.hasOwn(PUBLISHER, target.href)
    && !futureInterest(target, label)
    && (target.origin === nativeOrigin && JOB_DETAIL.test(target.pathname) || RECRUITMENT.test(label))
  const newLinks = links.filter(({ target, label }) => unexpectedLink(target, label))
  const newStaticNavigation = activeRecruitmentNavigationDeclarations(html).filter(item => unexpectedLink(new URL(item.href), item.label))
  const recruitingFrames = activeIframeDeclarations(html).filter(item => RECRUITMENT.test(`${item.href} ${item.label}`))
  const publicFeed = doc.nodes(node => node.tag === 'link' && /^application\/(?:rss|atom)\+xml$/i.test(node.attrs.type ?? '')).length > 0
  const structuredPosting = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? '')
    || /(?:^|\/)JobPosting\b/.test(node.attrs.itemtype ?? '')).length > 0
  const publishedSearch = doc.nodes(node => node.tag === 'form' && /\b(?:search|recruiting)\b/i.test(node.attrs.action ?? '')
    || [PUBLIC_SEARCH, CORPORATE_OPEN_ROLES].includes(url) && node.tag === 'select' && /country/i.test(node.attrs.name ?? '')).length > 0
  const resultCount = doc.nodes(node => node.tag === 'body').some(node => RESULTS.test(doc.text(node)))
  if (newLinks.length || newStaticNavigation.length || recruitingFrames.length || publicFeed || structuredPosting || publishedSearch || resultCount) {
    const routeSummary = target => ({
      origin: ['https:', 'http:'].includes(target.protocol) ? target.origin : null,
      path: /^\/(?:career|search|job|go|viewall)[a-z/-]*$/i.test(target.pathname) ? target.pathname : null,
      queryPresent: Boolean(target.search), fragmentPresent: Boolean(target.hash),
    })
    throw publisherGap('Indegene public vacancy declarations changed', {
      requestedUrl: url,
      publisherSignals: {
        newLinks: newLinks.slice(0, 6).map(({ target }) => routeSummary(target)),
        newStaticNavigation: newStaticNavigation.slice(0, 6).map(item => routeSummary(new URL(item.href))),
        recruitingFrameCount: recruitingFrames.length,
        publicFeed, structuredPosting, publishedSearch, resultCount,
      },
    })
  }

  return {
    url, title: titles[0], canonical: canonical[0] ?? null, searchDeclared, corporateDeclared, openRolesDeclared,
    futureInterestDeclared: links.some(({ target, label }) => futureInterest(target, label)),
    vacancyInventoryPublished: false,
  }
}

export async function runCurrentIndegene(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const observations = new Map()
  const publishers = []
  const io = createFirstPartyDocumentReader({
    ...options,
    sourceTimeoutMs: options.sourceTimeoutMs ?? 45000,
    async fetchImpl(url, init) {
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      observations.set(url, { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') })
      await requireNativeHttpResponse(response, url, {
        context: 'Indegene public recruiting publisher', signal: init.signal, callerSignal: options.signal ?? null,
      })
      return response
    },
  }, { source: SOURCE, urls: Object.keys(PUBLISHER) })
  const audit = () => {
    const stats = io.stats()
    return {
      source: SOURCE,
      companyIndiaTotal: null,
      companyGlobalTotal: null,
      lifecycleCleanupAllowed: false,
      sourceScopeComplete: false,
      publishers: [...publishers],
      ...stats,
      receipts: stats.receipts.map(receipt => ({ ...receipt, ...observations.get(receipt.requestedUrl) })),
    }
  }
  const inventory = (requests, reason) => normalizeInventoryEvidence({
    status: 'coverage-gap',
    surface: PUBLIC_SEARCH,
    firstParty: publishers.length > 0,
    listingComplete: false,
    lifecycleCleanupAllowed: false,
    pagesFetched: requests,
    reportedTotal: null,
    indiaFacetCount: null,
    reason,
  })

  try {
    for (const url of Object.keys(PUBLISHER)) {
      const { body } = await io.read(url)
      publishers.push(inspectPublisher(body, url))
    }
    const evidence = audit()
    const jobs = []
    attachInventoryEvidence(jobs, inventory(evidence.requests, 'Indegene’s public Careers pages do not establish a current vacancy inventory.'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: evidence, configurable: true })
    return jobs
  } catch (cause) {
    options.signal?.throwIfAborted()
    const error = cause instanceof Error ? cause : publisherGap('Indegene public publisher could not be read')
    const evidence = audit()
    const transportCode = error.cause?.code ?? (error.code === 'INDEGENE_PUBLIC_PUBLISHER_GAP' ? null : error.code)
    Object.assign(error, {
      abortRetries: true,
      lifecycleCleanupAllowed: false,
      sourceScopeComplete: false,
      ...(error.httpStatus == null && (transportCode || error.name === 'TimeoutError') ? {
        softFailure: true, failureKind: 'network_or_timeout', ...(transportCode ? { transportCode } : {}),
      } : {}),
      inventoryEvidence: inventory(evidence.requests, error.message),
      nativeCollectionEvidence: evidence,
    })
    throw error
  } finally {
    io.close()
  }
}
