import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import {
  activeHead,
  activeIframeDeclarations,
  activeRecruitmentNavigationDeclarations,
  readNativeDocument,
} from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'ambrane'
const HOME = 'https://ambraneindia.com/'
const CAREER = `${HOME}pages/career`
const HOME_TITLE = 'Ambrane India - Shop Power Banks, Cable, Chargers & Other Accessories'
const RECRUITMENT_LABEL = /\b(?:careers?|job openings?|vacancies|join our team|view jobs|apply now)\b/i
const RECRUITMENT_PATH = /\/(?:careers?|jobs?|join-us|openings)(?:\/|$)/i
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|sign in|log in|security verification)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE,
  code: 'AMBRANE_PUBLISHER_COVERAGE_GAP',
  partial: true,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  ...fields,
})

function requireSignal(condition, message) {
  if (!condition) throw gap(message, { failureKind: 'surface_drift_or_fail_closed' })
}

const inventory = (requests, firstParty, reason) => normalizeInventoryEvidence({
  status: 'coverage-gap',
  surface: CAREER,
  firstParty,
  listingComplete: false,
  pagesFetched: requests,
  lifecycleCleanupAllowed: false,
  reportedTotal: null,
  indiaFacetCount: null,
  verifiedAt: null,
  reason,
})

function inspect(html, url, title) {
  const { titles, metas } = activeHead(html)
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const openGraph = metas.filter(meta => meta.property === 'og:url')
  requireSignal(
    titles.length === 1 && titles[0] === title
      && canonical.length === 1 && canonical[0].attrs.href === url
      && openGraph.length === 1 && openGraph[0].content === url
      && /shopify-section/i.test(html) && /myshopify/i.test(html) && /\bcare@ambraneindia\.com\b/i.test(html),
    'Ambrane current Shopify employer identity changed',
  )

  const here = new URL(url)
  const anchors = doc.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, url))
  const recruiterLink = anchors.some(node => {
    const target = new URL(node.attrs.href, url)
    const fragmentOnly = target.origin === here.origin && target.pathname === here.pathname && target.search === here.search
    return !fragmentOnly && (RECRUITMENT_LABEL.test(doc.text(node)) || RECRUITMENT_PATH.test(target.pathname))
  })
  const listedRoles = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? ''))
  const recruiterFrame = activeIframeDeclarations(html).some(frame => /careers?|recruit|jobs?|apply/i.test(frame.href))
  const recruiterForms = doc.nodes(node => node.tag === 'form' && /career|apply|application|candidate/i.test(node.attrs.action ?? ''))
  requireSignal(
    !recruiterLink && !listedRoles.length && !recruiterFrame && !recruiterForms.length && !activeRecruitmentNavigationDeclarations(html).length,
    'Ambrane current publisher declares recruitment evidence that requires review',
  )

  const publisher = { url, title, recruitmentDeclared: false }
  if (url === CAREER) {
    const robots = metas.filter(meta => meta.name === 'robots')
    const main = doc.nodes(node => node.tag === 'main' && node.attrs.id === 'MainContent')
    requireSignal(
      robots.length === 1 && /^noindex,\s*nofollow$/i.test(robots[0].content ?? '')
        && main.length === 1 && doc.text(main[0]) === '',
      'Ambrane configured Career content or publication metadata changed',
    )
    Object.assign(publisher, { activeMainEmpty: true, noindexNofollow: true })
  }
  return publisher
}

export async function runCurrentAmbrane(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const observed = new Map()
  let firstParty = false
  const io = createFirstPartyDocumentReader({
    ...options,
    sourceTimeoutMs: options.sourceTimeoutMs ?? 45000,
    async fetchImpl(url, init) {
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      observed.set(url, {
        status: response.status,
        finalUrl: response.url,
        retryAfter: response.headers.get('retry-after'),
      })
      await requireNativeHttpResponse(response, url, {
        context: 'Ambrane official publisher',
        signal: init.signal,
        callerSignal: options.signal ?? null,
      })
      return response
    },
  }, { source: SOURCE, urls: [HOME, CAREER] })

  const stats = () => {
    const data = io.stats()
    return { ...data, receipts: data.receipts.map(receipt => ({ ...receipt, ...observed.get(receipt.requestedUrl) })) }
  }
  const evidence = audit => ({
    source: SOURCE,
    companyIndiaTotal: null,
    companyGlobalTotal: null,
    sourceScopeComplete: false,
    lifecycleCleanupAllowed: false,
    ...audit,
  })
  const read = async (url, title) => {
    const { body } = await io.read(url)
    if (ACCESS_PAGE.test(body)) {
      throw gap('Ambrane publisher returned an HTTP 200 access challenge', {
        status: 200,
        httpStatus: 200,
        requestedUrl: url,
        responseUrl: url,
        accessChallenge: true,
        failureKind: 'blocked_or_access_denied',
      })
    }
    return inspect(body, url, title)
  }

  try {
    const homepage = await read(HOME, HOME_TITLE)
    firstParty = true
    const career = await read(CAREER, 'Career')
    const audit = stats()
    const jobs = []
    attachInventoryEvidence(jobs, inventory(audit.requests, true, 'Ambrane official Career shell leaves native vacancy totals unknown'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {
      configurable: true,
      value: evidence({ homepage, career, ...audit }),
    })
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    const fields = ['status', 'httpStatus', 'requestedUrl', 'responseUrl', 'failureKind', 'accessChallenge', 'retryDelayMs']
    const originalFields = Object.fromEntries(fields.filter(key => error?.[key] !== undefined).map(key => [key, error[key]]))
    const failure = error?.code === 'AMBRANE_PUBLISHER_COVERAGE_GAP' || error?.name === 'TimeoutError'
      ? error
      : gap('Ambrane official publisher is unavailable', originalFields)
    const audit = stats()
    Object.assign(failure, {
      softFailure: true,
      abortRetries: true,
      lifecycleCleanupAllowed: false,
      inventoryEvidence: inventory(audit.requests, firstParty, failure.message),
      nativeCollectionEvidence: evidence(audit),
    })
    throw failure
  } finally {
    io.close()
  }
}
