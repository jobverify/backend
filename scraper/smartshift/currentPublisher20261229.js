import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import {
  activeHead,
  activeIframeDeclarations,
  activeRecruitmentNavigationDeclarations,
  readNativeDocument,
} from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'smartshift'
const REGISTERED = 'https://www.smartshiftnow.com/'
const CANONICAL = 'https://smartshiftnow.com/'
const ORIGINS = new Set([new URL(REGISTERED).origin, new URL(CANONICAL).origin])
const TITLE = 'SMARTSHIFT | Custom Website & Web Application Development'
const RECRUITMENT = /\b(?:careers?|recruit(?:ment|ing)?|jobs?|vacancies|openings?|join (?:us|our team)|work with us|apply now)\b/i
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE,
  code: 'SMARTSHIFT_PUBLISHER_COVERAGE_GAP',
  partial: true,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  ...fields,
})

const inventory = (pagesFetched, firstParty, reason) => normalizeInventoryEvidence({
  status: 'coverage-gap',
  surface: REGISTERED,
  firstParty,
  listingComplete: false,
  lifecycleCleanupAllowed: false,
  pagesFetched,
  reportedTotal: null,
  indiaFacetCount: null,
  verifiedAt: null,
  reason,
})

function inspectPublisher(html, url) {
  const doc = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  const canonical = doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const ogUrl = metas.filter(meta => meta.property === 'og:url')
  const ogName = metas.filter(meta => meta.property === 'og:site_name')
  const descriptions = metas.filter(meta => meta.name === 'description')
  if (titles.length !== 1 || titles[0] !== TITLE || canonical.length !== 1 || canonical[0].attrs.href !== CANONICAL
    || ogUrl.length !== 1 || ogUrl[0].content !== CANONICAL || ogName.length !== 1 || ogName[0].content !== 'SMARTSHIFT'
    || descriptions.length !== 1 || !/^SMARTSHIFT is a software development and technology solutions business operating through smartshiftnow\.com\./.test(descriptions[0].content ?? '')) {
    throw gap('SmartShift current registered publisher identity changed', { failureKind: 'surface_drift_or_fail_closed' })
  }

  const recruitmentLinks = doc.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, url)).some(node => {
    const link = new URL(node.attrs.href, url)
    return RECRUITMENT.test(`${doc.text(node)} ${link.hostname}${link.pathname}`)
  })
  const frames = activeIframeDeclarations(html).some(frame => RECRUITMENT.test(`${frame.label} ${frame.href}`))
  const roles = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? ''))
  const forms = doc.nodes(node => node.tag === 'form' && /career|apply|application|candidate/i.test(node.attrs.action ?? ''))
  if (recruitmentLinks || frames || roles.length || forms.length || activeRecruitmentNavigationDeclarations(html).length) {
    throw gap('SmartShift static recruiting declaration requires review', {
      failureKind: 'surface_drift_or_fail_closed',
      publisherVerified: true,
    })
  }

  const modules = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'module' && node.attrs.src && URL.canParse(node.attrs.src, url))
  const entry = modules.length === 1 ? new URL(modules[0].attrs.src, url) : null
  if (!entry || !ORIGINS.has(entry.origin) || entry.search || entry.hash || entry.username || entry.password
    || !/^\/assets\/index-[\w-]+\.js$/.test(entry.pathname)) {
    throw gap('SmartShift public client entry changed', { failureKind: 'surface_drift_or_fail_closed', publisherVerified: true })
  }
  return { url, canonical: CANONICAL, brand: 'SMARTSHIFT', declaredClientEntry: entry.href, staticRecruitmentDeclared: false }
}

export async function runCurrentSmartshift(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const observed = new Map()
  let firstParty = false
  const io = createFirstPartyDocumentReader({
    ...options,
    sourceTimeoutMs: options.sourceTimeoutMs ?? 45000,
    async fetchImpl(url, init) {
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      observed.set(url, { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') })
      await requireNativeHttpResponse(response, url, {
        context: 'SmartShift official publisher',
        signal: init.signal,
        callerSignal: options.signal ?? null,
      })
      return response
    },
  }, { source: SOURCE, urls: [REGISTERED, CANONICAL] })

  const evidence = () => {
    const audit = io.stats()
    return {
      source: SOURCE,
      companyIndiaTotal: null,
      companyGlobalTotal: null,
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
      ...audit,
      receipts: audit.receipts.map(receipt => ({ ...receipt, ...observed.get(receipt.requestedUrl) })),
    }
  }
  const inspect = async url => {
    const { body } = await io.read(url)
    if (ACCESS_PAGE.test(body)) {
      throw gap('SmartShift publisher returned an HTTP 200 access challenge', {
        status: 200, httpStatus: 200, requestedUrl: url, responseUrl: url,
        accessChallenge: true, failureKind: 'blocked_or_access_denied',
      })
    }
    return inspectPublisher(body, url)
  }

  try {
    const registered = await inspect(REGISTERED)
    firstParty = true
    const canonical = await inspect(CANONICAL)
    if (new URL(registered.declaredClientEntry).pathname !== new URL(canonical.declaredClientEntry).pathname) {
      throw gap('SmartShift publisher documents disagree on the public client entry', { failureKind: 'surface_drift_or_fail_closed' })
    }
    const audit = evidence()
    const jobs = []
    attachInventoryEvidence(jobs, inventory(audit.requests, true, 'SmartShift verifies a corporate application shell. Current vacancy totals are unknown.'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...audit, registered, canonical } })
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    const keys = ['status', 'httpStatus', 'requestedUrl', 'responseUrl', 'failureKind', 'accessChallenge', 'retryDelayMs']
    const fields = Object.fromEntries(keys.filter(key => error?.[key] !== undefined).map(key => [key, error[key]]))
    const failure = error?.code === 'SMARTSHIFT_PUBLISHER_COVERAGE_GAP' || error?.name === 'TimeoutError'
      ? error
      : gap('SmartShift official publisher is unavailable', fields)
    const audit = evidence()
    Object.assign(failure, {
      softFailure: true,
      abortRetries: true,
      lifecycleCleanupAllowed: false,
      inventoryEvidence: inventory(audit.requests, firstParty || failure.publisherVerified === true, failure.message),
      nativeCollectionEvidence: audit,
    })
    throw failure
  } finally {
    io.close()
  }
}
