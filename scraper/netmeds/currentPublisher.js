import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const ACCESS_STATUSES = new Set([401, 402, 403, 406, 407, 429, 451, 999])
const RCAREERS_ORIGIN = 'https://rcareers.ril.com'
const RCAREERS_HOME = /\/bc\/bsp\/sap\/zerec_home_page\/home_page\.do$/i
const ACCESS_COPY = /^(?:just a moment|request blocked|access denied|attention required|forbidden|sign in|log in)\b/i

function need(condition, message) {
  if (!condition) throw new Error(message)
}

function readLink(value, root) {
  if (!value || !URL.canParse(value, root)) return null
  const target = new URL(value, root)
  return target.protocol === 'https:' && !target.username && !target.password && !target.hash && !target.port ? target : null
}

function activeAnchors(document, root) {
  return document.nodes(node => node.tag === 'a' && node.attrs.href).map(node => ({ target: readLink(node.attrs.href, root), label: document.text(node) }))
}

function inspectHome(page, home) {
  const brands = page.document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'
    || node.tag === 'meta' && node.attrs.property === 'og:url')
    .map(node => readLink(node.attrs.href ?? node.attrs.content, home)?.href)
  need(page.titles.length === 1 && /\bNetmeds\b/i.test(page.titles[0]) && brands.includes(home), 'exact Netmeds homepage identity changed')
  const declared = activeAnchors(page.document, home).filter(({ label, target }) => /^careers?$/i.test(label)
    && target?.origin === RCAREERS_ORIGIN && !target.search && RCAREERS_HOME.test(target.pathname)).map(({ target }) => target.href)
  const unique = [...new Set(declared)]
  need(unique.length === 1, 'the active Netmeds Career declaration changed')
  return unique[0]
}

function inspectPortal({ document }, url) {
  const copy = document.nodes(node => node.tag === 'body').map(document.text).join(' ')
  const businessSelects = document.nodes(node => node.tag === 'select' && node.attrs.id === 'jbbus')
  const business = businessSelects.length === 1 ? document.nodes(node => node.tag === 'option' && /^Netmeds$/i.test(document.text(node)), businessSelects[0]) : []
  need(/\bWelcome to Reliance Retail\b/i.test(copy) && /\bJob Opportunities\b/i.test(copy) && business.length === 1,
    'the linked Reliance Retail portal or exact Netmeds business filter changed')
  const roleLinks = activeAnchors(document, url).filter(({ target }) => target?.origin === RCAREERS_ORIGIN
    && /job_description\.do$|\/jobs?\/\d+/i.test(target.pathname))
  const roleMarkup = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
    && /"@type"\s*:\s*"JobPosting"/.test(node.raw)).length
  return { kind: 'public-business-filter', publisherUrl: url, business: document.text(business[0]), filterId: 'jbbus',
    observedRoleLinks: roleLinks.length, observedJobPostingBlocks: roleMarkup }
}

export async function runCurrentNetmeds(home, { fetchImpl = globalThis.fetch, signal, now = () => new Date(), onAudit } = {}) {
  signal?.throwIfAborted()
  const deadline = AbortSignal.timeout(48000)
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline
  const responses = [], observations = []
  let firstParty = false
  const audit = { responses, observations, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false }
  const inventory = reason => normalizeInventoryEvidence({ status: 'coverage-gap', surface: home, firstParty, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: responses.filter(receipt => receipt.sha256).length, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: typeof now === 'function' ? now() : now, reason })
  const gap = (message, details = {}) => Object.assign(new Error(`Netmeds public careers: ${message}`), { softFailure: true, abortRetries: true,
    failureKind: 'coverage_gap', lifecycleCleanupAllowed: false, sourceScopeComplete: false, inventoryEvidence: inventory(message), sourceAudit: audit, ...details })

  async function read(url) {
    const receipt = { url, method: 'GET' }
    responses.push(receipt)
    const rejectAccess = (response, challenge) => {
      const cause = buildHttpError(response, url)
      Object.assign(receipt, { terminal: true, accessChallenge: challenge, retryAfter: response.headers.get('retry-after') })
      return gap(`HTTP ${response.status} held the exact recruitment page`, { cause, status: response.status, httpStatus: response.status,
        retryDelayMs: cause.retryDelayMs, requestUrl: url, failureKind: 'blocked_or_access_denied', accessChallenge: challenge, upstreamOutage: true })
    }
    const packet = await boundedDeclaredPublicGet(url, { signal: combined, timeoutMs: 19000, overflowError: new Error('page exceeded the byte cap'),
      fetchImpl: async (requested, init) => {
        const response = await fetchImpl(requested, { ...init, credentials: 'omit', headers: { ...init.headers, Accept: 'text/html,application/xhtml+xml' } })
        const location = readLink(response.headers.get('location'), url)
        const accountRedirect = location && /\b(?:login|sign[ -]?in|saml|oauth|authwall|checkpoint)\b/i.test(location.pathname)
        const challenge = isHttpAccessChallenge(response)
        Object.assign(receipt, { status: response.status, finalUrl: response.url, type: response.headers.get('content-type'), redirectDeclared: Boolean(location) })
        if (response.status === 200 && response.url === url && !challenge && /^text\/html\b/i.test(receipt.type ?? '')) return response
        void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
        if (challenge || ACCESS_STATUSES.has(response.status) || accountRedirect) throw rejectAccess(response, Boolean(challenge || accountRedirect))
        throw gap(`HTTP ${response.status} or declared page identity changed`, { status: response.status, httpStatus: response.status, requestUrl: url })
      },
    })
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    const html = new TextDecoder('utf8', { fatal: true }).decode(bytes)
    const { titles } = activeHead(html)
    if (titles.some(title => ACCESS_COPY.test(title)) || /\b(?:_cf_chl_opt|challenge-running|challenge-form)\b/i.test(html.slice(0, 18000))) {
      throw rejectAccess({ status: packet.status, url: packet.url, headers: new Headers(packet.headers) }, true)
    }
    Object.assign(receipt, { terminal: false, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    return { document: readNativeDocument(html), titles }
  }

  try {
    const handoff = inspectHome(await read(home), home)
    firstParty = true
    const portal = inspectPortal(await read(handoff), handoff)
    observations.push(portal)
    const jobs = attachInventoryEvidence([], inventory(portal.observedRoleLinks || portal.observedJobPostingBlocks
      ? 'The career publisher changed and requires exact review of its newly observed vacancy declarations.'
      : 'The declared publisher exposes the Netmeds business filter without a public vacancy inventory in the checked pages. India and wider totals remain unknown.'))
    attachSourceObservationEvidence(jobs, { source: 'netmeds', recordKind: 'hiring-signals', observedRecordCount: observations.length,
      observedVacancyCount: 0, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    if (typeof onAudit === 'function') await onAudit(audit)
    return jobs
  } catch (error) {
    signal?.throwIfAborted()
    if (error?.inventoryEvidence) throw error
    throw gap(error.message, { cause: error })
  }
}
