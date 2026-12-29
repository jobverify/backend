import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createCurrentDeclaredNativeRead, nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const ACCESS_STATUSES = new Set([401, 402, 403, 406, 407, 429, 451, 999])
const ACCESS_COPY = /^(?:just a moment|access denied|request blocked|forbidden|attention required|sign in|log in)\b/i

function inspectHomepage(html, home, board) {
  const { titles } = activeHead(html)
  const document = readNativeDocument(html)
  const body = document.nodes(node => node.tag === 'body').map(document.text).join(' ')
  const careers = document.nodes(node => node.tag === 'a' && /^Careers?$/i.test(document.text(node)))
  nativeContract(titles.length === 1 && titles[0] === 'Solar Group' && /\bSolar Industries India Limited\b/i.test(body),
    'the exact Solar Group employer identity changed')
  nativeContract(careers.length >= 2 && careers.every(node => URL.canParse(node.attrs.href, home)
    && new URL(node.attrs.href, home).href === board), 'the active Solar Group careers declaration changed')
  return careers.length
}

function inspectPreview(html, board) {
  const { titles, metas } = activeHead(html)
  const document = readNativeDocument(html)
  const body = document.nodes(node => node.tag === 'body').map(document.text).join(' ')
  const openGraph = metas.filter(meta => meta.property === 'og:title')
  nativeContract(titles.length === 1 && titles[0] === 'Solar Industries' && openGraph.length === 1
    && openGraph[0].content?.trim() === 'Solar Industries', 'the declared Darwinbox employer identity changed')
  const activeLinks = document.nodes(node => node.tag === 'a' && node.attrs.href).length
  const vacancyScripts = document.nodes(node => node.tag === 'script' && typeof node.attrs.src === 'string'
    && (!URL.canParse(node.attrs.src, board) || new URL(node.attrs.src, board).hostname !== 'static.cloudflareinsights.com')).length
  const nativeModel = document.nodes(node => node.tag === 'script' && /\b(?:JobPosting|jobDescription|vacancies)\b/i.test(node.raw ?? '')).length
  const refreshMetas = metas.filter(meta => /^refresh$/i.test(meta['http-equiv'] ?? '')).length
  return { kind: 'employer-careers-preview', publisherUrl: board, employer: titles[0], activeLinks, vacancyScripts, nativeModel, refreshMetas,
    previewOnly: /^Solar Industries\s*[-–]?$/i.test(body) && !(activeLinks || vacancyScripts || nativeModel || refreshMetas) }
}

export async function runCurrentSolarPublisher({ source, home, board }, { fetchImpl = globalThis.fetch, signal, now = () => new Date(), onAudit } = {}) {
  let declared = false
  const responses = [], observations = []
  const audit = { responses, observations, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false }
  const inventory = reason => normalizeInventoryEvidence({ status: 'coverage-gap', surface: home, firstParty: declared,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: responses.filter(row => row.sha256).length,
    reportedTotal: null, indiaFacetCount: null, verifiedAt: typeof now === 'function' ? now() : now, reason })
  const gap = (message, fields = {}) => Object.assign(new Error(`Solar Industries India public careers: ${message}`), { softFailure: true,
    abortRetries: true, failureKind: 'coverage_gap', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    inventoryEvidence: inventory(message), sourceAudit: audit, ...fields })
  const reader = createCurrentDeclaredNativeRead(source, url => url === home || declared && url === board, { signal, sourceTimeoutMs: 42000,
    fetchImpl: async (url, init) => {
      const receipt = { url, method: 'GET' }
      responses.push(receipt)
      const response = await fetchImpl(url, { ...init, credentials: 'omit', headers: { ...init.headers, Accept: 'text/html,application/xhtml+xml' } })
      const location = response.headers.get('location')
      const account = location && URL.canParse(location, url)
        && /\b(?:login|sign[ -]?in|saml|authwall|checkpoint)\b/i.test(new URL(location, url).pathname)
      const challenge = isHttpAccessChallenge(response) || Boolean(account)
      const type = response.headers.get('content-type')
      Object.assign(receipt, { status: response.status, finalUrl: response.url, type, redirectDeclared: Boolean(location), terminal: false })
      if (!challenge && response.status === 200 && response.url === url && /^text\/html\b/i.test(type ?? '')) return response
      void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
      if (challenge || ACCESS_STATUSES.has(response.status)) {
        const cause = buildHttpError(response, url)
        Object.assign(receipt, { terminal: true, accessChallenge: challenge, retryAfter: response.headers.get('retry-after') })
        throw gap(`HTTP ${response.status} held the exact recruiting read`, { cause, status: response.status, httpStatus: response.status,
          requestUrl: url, accessChallenge: challenge, retryDelayMs: cause.retryDelayMs, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
      }
      throw gap(`HTTP ${response.status} or declared response identity changed`, { status: response.status, httpStatus: response.status, requestUrl: url })
    },
  })

  async function read(url) {
    const bodyChallenge = () => {
      const receipt = responses.at(-1)
      Object.assign(receipt, { terminal: true, accessChallenge: true })
      return gap('the exact recruiting response was an access challenge', { status: receipt.status, httpStatus: receipt.status,
        requestUrl: url, accessChallenge: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
    }
    let page
    try { page = await reader.read(url) } catch (error) {
      if (error.message === `${source}: public access challenge`) throw bodyChallenge()
      throw error
    }
    if (activeHead(page.originalText).titles.some(title => ACCESS_COPY.test(title))) throw bodyChallenge()
    Object.assign(responses.at(-1), { bytes: page.bytes, sha256: page.bodySHA256 })
    return page.originalText
  }

  try {
    audit.declaredCareersLinks = inspectHomepage(await read(home), home, board)
    declared = true
    const preview = inspectPreview(await read(board), board)
    observations.push(preview)
    const jobs = attachInventoryEvidence([], inventory(preview.previewOnly
      ? 'The declared employer careers URL shows a branded preview without a public vacancy inventory. India and wider totals remain unknown.'
      : 'The declared employer careers page changed and its public vacancy coverage requires review.'))
    attachSourceObservationEvidence(jobs, { source, recordKind: 'hiring-signals', observedRecordCount: observations.length, observedVacancyCount: 0,
      sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    if (typeof onAudit === 'function') await onAudit(audit)
    return jobs
  } catch (error) {
    signal?.throwIfAborted()
    if (error?.inventoryEvidence) throw error
    throw gap(error.message, { cause: error })
  }
}
