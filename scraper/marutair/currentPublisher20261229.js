import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, activeIframeDeclarations, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'marutair'
export const JOBS_PAGE_URL = 'https://crm.marutair.com/jobs'
export const CANONICAL_JOBS_URL = 'https://erp.marutair.com/jobs'
const ODOO_ORIGINS = new Set([new URL(JOBS_PAGE_URL).origin, new URL(CANONICAL_JOBS_URL).origin])
const RECRUITING = /\b(?:careers?|jobs?|open positions|vacanc(?:y|ies)|openings?|apply now|recruitment)\b/i
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in|you are being redirected)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|sucuri_cloudproxy_js|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE, code: 'MARUT_AIR_ODOO_PUBLISHER_GAP', failureKind: 'surface_drift_or_fail_closed',
  sourceScopeComplete: false, ...fields,
})
const detailPath = /^\/jobs\/(?!apply\/)[a-z\d-]+-\d+\/?$/i
const safeOdoo = target => ODOO_ORIGINS.has(target.origin) && !target.username && !target.password && !target.search && !target.hash
const safeRole = value => {
  if (!URL.canParse(value)) return false
  const target = new URL(value)
  return safeOdoo(target) && detailPath.test(target.pathname)
}

function inspectPublisher(body, url) {
  const { titles, metas } = activeHead(body)
  const document = readNativeDocument(body)
  const canonical = document.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const company = document.nodes(node => node.tag === 'body').some(node => /\bMARUT AIR SYSTEMS (?:PRIVATE LIMITED|PVT LTD)\b/i.test(document.text(node)))
  const heading = document.nodes(node => /^h[1-3]$/.test(node.tag) && document.text(node) === 'Our Job Opportunities')
  if (titles.length !== 1 || !/^Jobs \| Marut Air(?: Systems Pvt Ltd)?$/.test(titles[0]) || !company || !heading.length
    || canonical.length !== 1 || canonical[0].attrs.href !== CANONICAL_JOBS_URL
    || !metas.some(meta => meta.property === 'og:url' && meta.content === CANONICAL_JOBS_URL)) {
    throw gap('Marut Air’s official Odoo publisher or canonical declaration changed', { requestedUrl: url })
  }

  const links = document.nodes(node => node.tag === 'a' && node.attrs.href && !node.attrs.href.startsWith('#') && URL.canParse(node.attrs.href, url))
    .map(node => ({ label: document.text(node), address: new URL(node.attrs.href, url) }))
    .filter(link => ['http:', 'https:'].includes(link.address.protocol))
  const roles = new Map(links.filter(({ address }) => safeRole(address.href)).map(({ address }) => [address.pathname, address.href]))
  const unexpected = links.some(({ address, label }) => ![JOBS_PAGE_URL, CANONICAL_JOBS_URL].includes(address.href)
    && !safeRole(address.href) && (RECRUITING.test(label) || address.pathname.startsWith('/jobs/')))
  const searchForms = document.nodes(node => node.tag === 'form' && /\/(?:jobs?|search)(?:\/|$)/i.test(node.attrs.action ?? ''))
  const structured = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? '')
    || /(?:^|\/)JobPosting\b/.test(node.attrs.itemtype ?? ''))
  const emptyCopy = document.nodes(node => ['p', 'h2', 'h3', 'div'].includes(node.tag))
    .map(node => document.text(node)).some(text => /^There are currently no open job opportunities(?:, but feel free to contact us for a spontaneous application\.)?\.?$/i.test(text))
  if (unexpected || searchForms.length || activeRecruitmentNavigationDeclarations(body).length
    || activeIframeDeclarations(body).some(frame => RECRUITING.test(`${frame.href} ${frame.label}`)) || emptyCopy && (roles.size || structured.length)
    || !emptyCopy && !roles.size) throw gap('Marut Air’s public vacancy publication changed', { requestedUrl: url })
  return { roles, emptyCopy, canonical: CANONICAL_JOBS_URL }
}

export async function runCurrentMarutAir(options, { extractJobCards, extractJobDetail, scrapedAt, limit }) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const observations = new Map()
  let firstParty = false
  const publishers = []
  const io = createFirstPartyDocumentReader({
    ...options,
    sourceTimeoutMs: options.sourceTimeoutMs ?? 45000,
    async fetchImpl(url, init) {
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      observations.set(url, { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') })
      await requireNativeHttpResponse(response, url, {
        context: 'Marut Air official public Odoo Jobs', signal: init.signal, callerSignal: options.signal ?? null,
      })
      return response
    },
  }, { source: SOURCE, urls: [JOBS_PAGE_URL, CANONICAL_JOBS_URL], roleURL: safeRole })
  const audit = () => {
    const stats = io.stats()
    return { source: SOURCE, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false, sourceScopeComplete: false,
      publishers: [...publishers], ...stats, receipts: stats.receipts.map(row => ({ ...row, ...observations.get(row.requestedUrl) })) }
  }
  const inventory = (reason, empty = false) => normalizeInventoryEvidence({
    status: empty ? 'verified-empty' : 'coverage-gap', surface: CANONICAL_JOBS_URL, firstParty,
    listingComplete: empty, lifecycleCleanupAllowed: false, pagesFetched: io.stats().requests,
    reportedTotal: empty ? 0 : null, indiaFacetCount: empty ? 0 : null, verifiedAt: empty ? scrapedAt : null, reason,
  })
  const read = async url => {
    const { body } = await io.read(url)
    if (ACCESS_PAGE.test(body)) throw gap('Marut Air’s public Odoo publisher returned an HTTP 200 access challenge', {
      status: 200, httpStatus: 200, requestedUrl: url, responseUrl: url, accessChallenge: true, failureKind: 'blocked_or_access_denied',
    })
    return body
  }

  try {
    const registered = inspectPublisher(await read(JOBS_PAGE_URL), JOBS_PAGE_URL)
    firstParty = true
    publishers.push({ url: JOBS_PAGE_URL, canonical: registered.canonical, explicitlyEmpty: registered.emptyCopy })
    const canonicalBody = await read(CANONICAL_JOBS_URL)
    const canonical = inspectPublisher(canonicalBody, CANONICAL_JOBS_URL)
    publishers.push({ url: CANONICAL_JOBS_URL, canonical: canonical.canonical, explicitlyEmpty: canonical.emptyCopy })
    if (registered.emptyCopy !== canonical.emptyCopy || registered.roles.size !== canonical.roles.size
      || [...registered.roles.keys()].some(key => !canonical.roles.has(key))) throw gap('Marut Air’s CRM and ERP Jobs publishers disagree')

    const jobs = []
    if (!canonical.emptyCopy) {
      const candidates = extractJobCards(canonicalBody, { requireHistoricalSignal: false })
      if (candidates.length !== canonical.roles.size || new Set(candidates.map(role => role.jobId)).size !== candidates.length) {
        throw gap('Marut Air’s active native job identities changed')
      }
      const selected = candidates.filter(role => role.country?.toLowerCase() === 'india')
      for (const listing of limit > 0 ? selected.slice(0, limit) : selected) {
        const url = canonical.roles.get(new URL(listing.detailUrl).pathname)
        if (!url) throw gap('Marut Air active detail link could not be reconciled')
        io.allowRole(url)
        const body = await read(url)
        const job = extractJobDetail(body, { ...listing, detailUrl: url })
        const application = new URL(job.applyUrl)
        if (!safeOdoo(application) || !application.pathname.startsWith('/jobs/apply/') || !application.pathname.endsWith(`-${job.jobId}`)) {
          throw gap('Marut Air public role application declaration changed')
        }
        jobs.push({ ...job, source: SOURCE, link: job.applyUrl, scrapedAt, lifecycleCleanupAllowed: false, sourceScopeComplete: false })
      }
    }
    attachInventoryEvidence(jobs, inventory(canonical.emptyCopy ? 'The matched Marut Air Odoo Jobs publishers explicitly report no current vacancies.'
      : 'Marut Air’s configured Odoo Jobs publisher leaves company-wide vacancy coverage unverified.', canonical.emptyCopy))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...audit(), configuredBoardVacancyCount: canonical.emptyCopy ? 0 : null }, configurable: true })
    return jobs
  } catch (cause) {
    options.signal?.throwIfAborted()
    const error = cause instanceof Error ? cause : gap('Marut Air’s Odoo publisher could not be read')
    const transportCode = error.cause?.code ?? (error.code === 'MARUT_AIR_ODOO_PUBLISHER_GAP' ? null : error.code)
    Object.assign(error, { abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      ...(error.httpStatus == null && (transportCode || error.name === 'TimeoutError') ? {
        softFailure: true, failureKind: 'network_or_timeout', ...(transportCode ? { transportCode } : {}),
      } : {}),
      inventoryEvidence: inventory(error.message), nativeCollectionEvidence: audit(),
    })
    throw error
  } finally {
    io.close()
  }
}
