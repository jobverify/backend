import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import {
  activeHead,
  activeIframeDeclarations,
  activeRecruitmentNavigationDeclarations,
  readNativeDocument,
} from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'ajsk'
const HOME = 'https://www.ajsk.com/'
const API_ROOT = `${HOME}wp-json/`
const PAGES = `${API_ROOT}wp/v2/pages?per_page=100`
const PUBLIC_PAGES = new Map([
  ['home-4', { title: 'Home', url: HOME }],
  ['kontakt', { title: 'Kontakt', url: `${HOME}kontakt/` }],
  ['impressum', { title: 'Impressum', url: `${HOME}impressum/` }],
])
const RECRUITMENT = /\b(?:careers?|recruit(?:ment|ing)?|jobs?|vacancies|openings?|apply now|karriere|stellenangebote|offene stellen|bewerben)\b/i
const RECRUITMENT_PATH = /\/(?:careers?|jobs?|join-us|work-with-us|openings|karriere|stellen)\b/i
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE,
  code: 'AJSK_PUBLISHER_COVERAGE_GAP',
  partial: true,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  ...fields,
})

const inventory = (pagesFetched, firstParty, reason) => normalizeInventoryEvidence({
  status: 'coverage-gap',
  surface: HOME,
  firstParty,
  listingComplete: false,
  lifecycleCleanupAllowed: false,
  pagesFetched,
  reportedTotal: null,
  indiaFacetCount: null,
  verifiedAt: null,
  reason,
})

function inspectRecruitment(html) {
  const doc = readNativeDocument(html)
  const anchors = doc.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, HOME))
  const recruitingLink = anchors.some(node => {
    const target = new URL(node.attrs.href, HOME)
    return RECRUITMENT.test(`${doc.text(node)} ${target.hostname}`) || RECRUITMENT_PATH.test(target.pathname)
  })
  const frame = activeIframeDeclarations(html).some(item => RECRUITMENT.test(`${item.label} ${item.href}`) || RECRUITMENT_PATH.test(item.href))
  const schema = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? ''))
  const candidateForms = doc.nodes(node => node.tag === 'form' && /career|apply|application|candidate|bewerb/i.test(node.attrs.action ?? ''))
  if (recruitingLink || frame || schema.length || candidateForms.length || activeRecruitmentNavigationDeclarations(html).length) {
    throw gap('AJSK current publisher declares recruiting evidence that requires review', { failureKind: 'surface_drift_or_fail_closed' })
  }
  return doc
}

function inspectHomepage(html) {
  if (ACCESS_PAGE.test(html)) {
    throw gap('AJSK official publisher returned an HTTP 200 access challenge', {
      status: 200, httpStatus: 200, requestedUrl: HOME, responseUrl: HOME,
      accessChallenge: true, failureKind: 'blocked_or_access_denied',
    })
  }
  const doc = inspectRecruitment(html)
  const { titles } = activeHead(html)
  const canonicals = doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const api = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'https://api.w.org/')
  const activeText = doc.nodes(node => node.tag === 'body').map(node => doc.text(node)).join(' ')
  if (titles.length !== 1 || titles[0] !== 'AJSK GmbH' || canonicals.length !== 1 || canonicals[0].attrs.href !== HOME
    || api.length !== 1 || api[0].attrs.href !== API_ROOT || !/herzlich willkommen bei der AJSK GmbH/i.test(activeText)) {
    throw gap('AJSK official company publisher or WordPress API declaration changed', { failureKind: 'surface_drift_or_fail_closed' })
  }
  return { companyLegalName: 'AJSK GmbH', canonical: HOME, declaredWordPressApiRoot: API_ROOT }
}

function inspectPages(body, receipt) {
  const pages = JSON.parse(body)
  if (!Array.isArray(pages) || pages.length !== PUBLIC_PAGES.size
    || receipt.wordpressTotal !== String(pages.length) || receipt.wordpressTotalPages !== '1' || receipt.hasNextPage) {
    throw gap('AJSK published Pages inventory is incomplete or changed', { failureKind: 'surface_drift_or_fail_closed' })
  }
  const matched = new Set()
  const ids = new Set()
  const observations = pages.map(page => {
    const expected = PUBLIC_PAGES.get(page?.slug)
    if (!expected || matched.has(page.slug) || !Number.isSafeInteger(page.id) || page.id < 1 || ids.has(page.id)
      || page.status !== 'publish' || page.link !== expected.url || page.title?.rendered !== expected.title) {
      throw gap('AJSK published page identity changed', { failureKind: 'surface_drift_or_fail_closed' })
    }
    if (typeof page.content?.rendered === 'string') inspectRecruitment(page.content.rendered)
    matched.add(page.slug)
    ids.add(page.id)
    return { id: page.id, slug: page.slug, title: expected.title, url: expected.url }
  })
  return { collection: PAGES, publicPageCount: observations.length, pages: observations }
}

export async function runCurrentAjsk(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const caller = options.signal
  caller?.throwIfAborted()
  const sourceTimeoutMs = options.sourceTimeoutMs ?? 45000
  const requestTimeoutMs = options.requestTimeoutMs ?? 15000
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 180000
    || !Number.isSafeInteger(requestTimeoutMs) || requestTimeoutMs < 1 || requestTimeoutMs > 15000) {
    throw RangeError('Invalid AJSK public read deadline')
  }
  const deadline = AbortSignal.timeout(sourceTimeoutMs)
  const signal = caller ? AbortSignal.any([caller, deadline]) : deadline
  const receipts = []
  let firstParty = false
  let decodedBytes = 0

  const evidence = () => ({
    source: SOURCE,
    companyIndiaTotal: null,
    companyGlobalTotal: null,
    sourceScopeComplete: false,
    lifecycleCleanupAllowed: false,
    requests: receipts.length,
    decodedBytes,
    receipts: structuredClone(receipts),
    sourceTimeoutMs,
    requestTimeoutMs,
  })

  async function acquire(url, mime) {
    const receipt = { requestedUrl: url, method: 'GET', status: null, bodyComplete: false }
    receipts.push(receipt)
    const original = await boundedDeclaredPublicGet(url, {
      signal,
      timeoutMs: requestTimeoutMs,
      overflowError: gap('AJSK original response exceeded the public read limit'),
      async fetchImpl(input, init) {
        const response = await fetchImpl(input, { ...init, credentials: 'omit', headers: { ...init.headers, Accept: mime } })
        Object.assign(receipt, {
          status: response.status,
          finalUrl: response.url,
          mime: response.headers.get('content-type'),
          retryAfter: response.headers.get('retry-after'),
          wordpressTotal: response.headers.get('x-wp-total'),
          wordpressTotalPages: response.headers.get('x-wp-totalpages'),
          hasNextPage: /rel\s*=\s*"?next\b/i.test(response.headers.get('link') ?? ''),
        })
        await requireNativeHttpResponse(response, input, { context: 'AJSK official publisher', signal: init.signal, callerSignal: caller ?? null })
        if (receipt.mime?.split(';', 1)[0].toLowerCase() !== mime) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw gap('AJSK public document has an unexpected content type', { failureKind: 'surface_drift_or_fail_closed' })
        }
        return response
      },
    })
    const bytes = Buffer.from(original.bodyBase64, 'base64')
    decodedBytes += bytes.length
    Object.assign(receipt, { bodyComplete: true, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    return { body: new TextDecoder('utf-8', { fatal: true }).decode(bytes), receipt }
  }

  try {
    const homepage = await acquire(HOME, 'text/html')
    const publisher = inspectHomepage(homepage.body)
    firstParty = true
    const pages = await acquire(PAGES, 'application/json')
    const pageInventory = inspectPages(pages.body, pages.receipt)
    const audit = evidence()
    const jobs = []
    attachInventoryEvidence(jobs, inventory(audit.requests, true, 'AJSK WordPress page count describes the published brochure. Current vacancy totals are unknown.'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...audit, publisher, pageInventory } })
    return jobs
  } catch (error) {
    caller?.throwIfAborted()
    const keys = ['status', 'httpStatus', 'requestedUrl', 'responseUrl', 'failureKind', 'accessChallenge', 'retryDelayMs']
    const fields = Object.fromEntries(keys.filter(key => error?.[key] !== undefined).map(key => [key, error[key]]))
    const failure = error?.code === 'AJSK_PUBLISHER_COVERAGE_GAP' || error?.name === 'TimeoutError'
      ? error
      : gap('AJSK official publisher or Pages collection is unavailable', fields)
    const audit = evidence()
    Object.assign(failure, {
      softFailure: true,
      abortRetries: true,
      lifecycleCleanupAllowed: false,
      inventoryEvidence: inventory(audit.requests, firstParty, failure.message),
      nativeCollectionEvidence: audit,
    })
    throw failure
  }
}
