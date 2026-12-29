import { createHash } from 'node:crypto'
import { parse } from 'acorn'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { successFactorsUnifiedSearch } from '../../scraper-support/utils/recruitmentSuccessFactorsUnified.js'

const SOURCE = 'vestas'
const HOME = 'https://careers.vestas.com/'
export const CATEGORY_URL = `${HOME}viewalljobs/?locale=en_US`
export const INDIA_SEARCH_URL = `${HOME}search/?q=&locationsearch=India`
const JOB_QUERY_PATH = '/services/recruiting/v1/jobs'
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, detail = {}) => firstPartyFailure(SOURCE, message, { source: SOURCE,
  code: 'VESTAS_PUBLIC_PUBLISHER_GAP', sourceScopeComplete: false, failureKind: 'surface_drift_or_fail_closed', ...detail })

function publishedForm(document) {
  return document.nodes(node => node.tag === 'form' && node.attrs.action && URL.canParse(node.attrs.action, HOME)
    && new URL(node.attrs.action, HOME).href === `${HOME}search/` && (node.attrs.method ?? 'get').toLowerCase() === 'get')
    .some(form => ['q', 'locationsearch'].every(name => document.nodes(node => node.tag === 'input' && node.attrs.name === name
      && (node.attrs.type ?? 'text').toLowerCase() === 'text', form).length === 1))
}

function searchHeaderContract(body) {
  const matches = []
  const visit = node => {
    if (!node || typeof node !== 'object') return
    if (node.type === 'CallExpression' && node.callee?.property?.name === 'ajax' && node.arguments[0]?.type === 'ObjectExpression') {
      const options = new Map(node.arguments[0].properties.filter(prop => prop.type === 'Property' && !prop.computed)
        .map(prop => [prop.key.name ?? prop.key.value, prop.value]))
      if (options.get('url')?.value === JOB_QUERY_PATH && options.get('type')?.value === 'POST') {
        matches.push(options.has('headers') || options.has('beforeSend') || options.has('xhrFields'))
      }
    }
    for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(visit); else if (value && typeof value === 'object') visit(value)
  }
  visit(parse(body, { ecmaVersion: 'latest' }))
  return matches.length === 1 && matches[0]
}

function reviewedAsset(value) {
  const url = new URL(value)
  return url.origin === new URL(HOME).origin && !url.username && !url.password && !url.hash
    && /^\/platform\/js\/j2w\/min\/j2w\.(?:searchManager|searchResultsUnify)\.min\.js$/.test(url.pathname)
    && url.searchParams.size === 1 && /^[a-f\d]{6,64}$/i.test(url.searchParams.get('h') ?? '')
}

export async function runCurrentVestas(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const sourceTimeoutMs = options.sourceTimeoutMs ?? 55000
  const requestTimeoutMs = options.requestTimeoutMs ?? 15000
  if (!Number.isSafeInteger(sourceTimeoutMs) || sourceTimeoutMs < 1 || sourceTimeoutMs > 180000
    || !Number.isSafeInteger(requestTimeoutMs) || requestTimeoutMs < 1 || requestTimeoutMs > 15000) {
    throw RangeError('Invalid Vestas public read deadline')
  }
  const deadline = AbortSignal.timeout(sourceTimeoutMs)
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline
  const receipts = []
  let firstParty = false
  let decodedBytes = 0
  let categoryRange = null
  let nativeSearch = null
  const evidence = () => ({ source: SOURCE, companyIndiaTotal: null, companyGlobalTotal: null,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, categoryRange, nativeSearch,
    requests: receipts.length, decodedBytes, receipts: structuredClone(receipts) })
  const inventory = reason => normalizeInventoryEvidence({ status: 'coverage-gap', surface: INDIA_SEARCH_URL,
    firstParty, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: receipts.length,
    reportedTotal: null, indiaFacetCount: null, reason })

  async function read(url, asset = false) {
    signal.throwIfAborted()
    if (asset ? !reviewedAsset(url) : ![CATEGORY_URL, HOME, INDIA_SEARCH_URL].includes(url)) throw gap('Unbound Vestas public read')
    const receipt = { requestedUrl: url, method: 'GET', requestedAt: new Date().toISOString(), status: null, bodyComplete: false }
    receipts.push(receipt)
    try {
      const response = await boundedDeclaredPublicGet(url, {
        signal, timeoutMs: requestTimeoutMs, overflowError: gap('Vestas public response exceeded the byte limit'),
        async fetchImpl(input, init) {
          const accept = asset ? 'application/javascript,text/javascript' : 'text/html'
          const original = await fetchImpl(input, { ...init, credentials: 'omit', cache: 'no-store', headers: { ...init.headers, Accept: accept } })
          Object.assign(receipt, { status: original.status, finalUrl: original.url, retryAfter: original.headers.get('retry-after'), contentType: original.headers.get('content-type') })
          await requireNativeHttpResponse(original, input, {
            context: 'Vestas official Careers and public listing client', signal: init.signal, callerSignal: options.signal ?? null,
          })
          const mime = receipt.contentType?.split(';', 1)[0].toLowerCase()
          if (!(asset ? ['application/javascript', 'text/javascript'] : ['text/html', 'application/xhtml+xml']).includes(mime)) {
            await disposeResponseBody(original, { signal: init.signal, bestEffort: true })
            throw gap('Vestas public response MIME changed', { requestedUrl: url, httpStatus: original.status })
          }
          return original
        },
      })
      const bytes = Buffer.from(response.bodyBase64, 'base64')
      decodedBytes += bytes.length
      Object.assign(receipt, { bodyComplete: true, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
      if (decodedBytes > 32 * 1024 * 1024) throw gap('Aggregate Vestas public response limit exceeded')
      const body = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      if (!asset && ACCESS_PAGE.test(body)) throw gap('Vestas public Careers returned an HTTP 200 access challenge', {
        status: 200, httpStatus: 200, requestedUrl: url, responseUrl: url, accessChallenge: true, failureKind: 'blocked_or_access_denied',
      })
      return body
    } finally {
      receipt.completedAt = new Date().toISOString()
    }
  }

  try {
    const category = await read(CATEGORY_URL)
    const categoryDocument = readNativeDocument(category)
    if (!activeHead(category).titles.includes('View all jobs - Jobs at Vestas')
      || !categoryDocument.nodes(node => /^h[1-4]$/.test(node.tag) && categoryDocument.text(node) === 'Search by Category').length
      || !categoryDocument.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, CATEGORY_URL)
        && new URL(node.attrs.href, CATEGORY_URL).href === HOME && categoryDocument.text(node) === 'Vestas Careers').length) {
      throw gap('Vestas official category index or Careers declaration changed')
    }
    categoryRange = categoryDocument.nodes(node => categoryDocument.hasClass(node, 'paginationLabel'))
      .map(node => categoryDocument.text(node)).find(value => /^Results?\s+\d+\s*[-–]\s*\d+\s+of\s+\d+$/i.test(value)) ?? null
    firstParty = true
    const home = await read(HOME)
    if (!activeHead(home).titles.includes('Jobs at Vestas') || !publishedForm(readNativeDocument(home))) {
      throw gap('Vestas official public location search declaration changed')
    }

    const selected = await read(INDIA_SEARCH_URL)
    const document = readNativeDocument(selected)
    const current = successFactorsUnifiedSearch(document, INDIA_SEARCH_URL)
    const inline = document.nodes(node => node.tag === 'script' && !node.attrs.src).map(node => node.raw ?? '')
    const globalSessionSetup = inline.some(body => /ajaxSetup|ajaxPrefilter|setRequestHeader/i.test(body)
      && /\bcsrf\w*\b|x-csrf-token|authorization|withCredentials|document\.cookie/i.test(body))
    const rolePublication = document.nodes(node => node.tag === 'a' && /\/job\/[^/]+\/\d+/i.test(node.attrs.href ?? '')
      || /(?:^|\/)JobPosting\b/.test(node.attrs.itemtype ?? '')
      || node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? ''))
    if (!activeHead(selected).titles.includes('India - Vestas Jobs') || current?.companyId !== 'vestas' || current.locale !== 'en_GB'
      || !globalSessionSetup || rolePublication.length || !reviewedAsset(current.managerURL) || !reviewedAsset(current.rendererURL)) {
      throw gap('Vestas native India vacancy publication or request setup changed')
    }
    const manager = await read(current.managerURL, true)
    const renderer = await read(current.rendererURL, true)
    if (!searchHeaderContract(manager) || !renderer.includes('resultStyles.currentLocale') || !renderer.includes('/job/')) {
      throw gap('Vestas native listing renderer contract changed')
    }
    nativeSearch = { publisher: current.companyId, locale: current.locale, url: INDIA_SEARCH_URL,
      queryMethod: 'POST', queryPath: JOB_QUERY_PATH, sessionGate: true, queryAttempted: false, vacancyInventoryPublished: false }
    const jobs = []
    attachInventoryEvidence(jobs, inventory('The public Vestas India view declares a provider-session search and leaves the current vacancy inventory unknown.'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: evidence(), configurable: true })
    return jobs
  } catch (cause) {
    options.signal?.throwIfAborted()
    const error = cause instanceof Error ? cause : gap('Vestas public Careers could not be read')
    const transportCode = error.cause?.code ?? (error.code === 'VESTAS_PUBLIC_PUBLISHER_GAP' ? null : error.code)
    Object.assign(error, { abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      ...(error.httpStatus == null && (transportCode || error.name === 'TimeoutError') ? {
        softFailure: true, failureKind: 'network_or_timeout', ...(transportCode ? { transportCode } : {}),
      } : {}),
      inventoryEvidence: inventory(error.message), nativeCollectionEvidence: evidence(),
    })
    throw error
  }
}
