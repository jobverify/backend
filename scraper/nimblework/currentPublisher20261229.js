import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE = 'nimblework'
const gap = (message, detail = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE, code: 'NIMBLE_WORK_PUBLIC_PUBLISHER_GAP', sourceScopeComplete: false, failureKind: 'surface_drift_or_fail_closed', ...detail,
})

function adaptPageCallback(callback) {
  return async (url, init) => {
    const page = await callback(url, init)
    if (!page || !Number.isInteger(page.status)) throw gap('Nimble Work page callback returned invalid HTTP metadata')
    const headers = new Headers(page.headers)
    if (page.status !== 200) return { status: page.status, url: page.url ?? url, headers, body: page.body ?? null }
    if (!headers.has('content-type')) headers.set('content-type', 'text/html')
    if (typeof page.html !== 'string' || Buffer.byteLength(page.html) > 16 * 1024 * 1024) {
      throw gap('Nimble Work page callback returned missing or oversized HTML')
    }
    return Object.defineProperty(new Response(page.html, { status: page.status, headers }), 'url', { value: page.url ?? url })
  }
}

export function createCurrentNimbleWorkReader(options, { urls, openingsUrl, suppliedPage }) {
  const fetchImpl = options.fetchImpl ?? (suppliedPage ? adaptPageCallback(suppliedPage) : globalThis.fetch)
  const observed = new Map()
  let firstParty = false
  let roleCount = null
  const io = createFirstPartyDocumentReader({
    ...options,
    sourceTimeoutMs: options.sourceTimeoutMs ?? 45000,
    async fetchImpl(url, init) {
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      observed.set(url, { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') })
      await requireNativeHttpResponse(response, url, {
        context: 'Nimble Work first-party Careers', signal: init.signal, callerSignal: options.signal ?? null,
      })
      return response
    },
  }, { source: SOURCE, urls })
  const audit = () => {
    const stats = io.stats()
    return { source: SOURCE, companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      observedNativeRoleCount: roleCount, ...stats, receipts: stats.receipts.map(row => ({ ...row, ...observed.get(row.requestedUrl) })) }
  }
  const inventory = (reason, evidence) => normalizeInventoryEvidence({ status: 'coverage-gap', surface: openingsUrl,
    firstParty, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: evidence.requests,
    reportedTotal: null, indiaFacetCount: null, reason })

  return {
    async read(url) {
      const { body } = await io.read(url)
      const { titles } = activeHead(body)
      const document = readNativeDocument(body)
      if (titles.some(title => /^(?:just a moment|access denied|request blocked|attention required|forbidden|log in|sign in)/i.test(title))
        || document.nodes(node => node.tag === 'form' && /^(?:challenge-form|cf-challenge-form)$/i.test(node.attrs.id ?? '')).length) {
        throw gap('Nimble Work first-party Careers returned an HTTP 200 access challenge', { status: 200, httpStatus: 200,
          requestedUrl: url, responseUrl: url, accessChallenge: true, failureKind: 'blocked_or_access_denied' })
      }
      return { body, document }
    },
    gap,
    confirmPublisher() { firstParty = true },
    finish(jobs, records) {
      roleCount = records.length
      const unresolvedWorksites = records.filter(role => role.sourceCountryScopeUnresolved
        || role.country === 'India' && !role.sourceIndiaWorksiteQualified)
        .map(({ requisitionId, title, location }) => ({ requisitionId, title, location }))
      attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows',
        observedRecordCount: roleCount, observedVacancyCount: roleCount, sourceScopeComplete: false })
      const evidence = { ...jobs.nativeCollectionEvidence, ...audit(), unresolvedWorksites }
      attachInventoryEvidence(jobs, inventory(unresolvedWorksites.length
        ? 'The careers roster includes roles with an unresolved worksite.'
        : 'The currently configured Nimble Work role page leaves broader vacancy coverage unverified.', evidence))
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: evidence, configurable: true })
      return jobs
    },
    failure(cause) {
      options.signal?.throwIfAborted()
      const error = cause instanceof Error ? cause : gap('Nimble Work’s public Careers could not be read')
      const transportCode = error.cause?.code ?? (error.code === 'NIMBLE_WORK_PUBLIC_PUBLISHER_GAP' ? null : error.code)
      const evidence = audit()
      return Object.assign(error, { abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
        ...(error.httpStatus == null && (transportCode || error.name === 'TimeoutError') ? {
          softFailure: true, failureKind: 'network_or_timeout', ...(transportCode ? { transportCode } : {}),
        } : {}), inventoryEvidence: inventory(error.message, evidence), nativeCollectionEvidence: evidence })
    },
    close: io.close,
  }
}
