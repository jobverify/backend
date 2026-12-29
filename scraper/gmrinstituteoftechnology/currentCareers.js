import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const accessRoute = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const retryableTransport = new Set(['EAI_AGAIN', 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT'])
const terminalTransport = new Set(['ENOTFOUND', 'ERR_TLS_CERT_ALTNAME_INVALID', 'CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'])

export async function readCurrentGmrit(profile, options) {
  const { source, homepage, careers, verifyHomepage, readJobs } = profile
  const { fetchImpl = globalThis.fetch, signal, now } = options
  const failure = (message, fields = {}) => firstPartyFailure(source, message, { failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields })
  const reader = createFirstPartyDocumentReader({ ...options, fetchImpl: async (requested, init) => {
    const response = await fetchImpl(requested, init)
    const location = response.headers.get('location')
    if (response.status === 423 || response.headers.get('x-vercel-mitigated') === 'challenge' || accessRoute.test(location ?? '')) {
      const error = buildHttpError(response, requested)
      await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
      throw Object.assign(error, { abortRetries: true, softFailure: true, upstreamOutage: true,
        sourceScopeComplete: false, lifecycleCleanupAllowed: false, failureKind: 'blocked_or_access_denied', location })
    }
    await requireNativeHttpResponse(response, requested, { context: 'Exact GMR Institute of Technology publisher',
      signal: init.signal, callerSignal: signal })
    return response
  } }, { source, urls: [homepage, careers] })

  let requestedUrl = homepage
  try {
    const opening = await reader.read(homepage)
    const home = readNativeDocument(opening.body)
    const hasActiveCareers = home.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string'
      && URL.canParse(node.attrs.href, homepage) && new URL(node.attrs.href, homepage).href === careers).length > 0
    if (!verifyHomepage(opening.body) || !hasActiveCareers || home.nodes(node => node.tag === 'base').length) {
      throw failure('The current active homepage careers declaration changed')
    }
    requestedUrl = careers
    const document = await reader.read(careers)
    const positions = readJobs(document.body).map(({ applyUrl, company, department, jobId, location, minimumQualification, sourceUrl, title }) => ({
      company, department, jobId, location, minimumQualification, sourceUrl, title,
      applicationDeclaration: applyUrl, sourceDetailComplete: false, applicationUrlQualified: false,
    }))
    reader.check()
    const jobs = []
    const observations = { source, recordKind: 'vacancy-rows', observedRecordCount: positions.length,
      observedVacancyCount: positions.length, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null }
    attachSourceObservationEvidence(jobs, observations)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      ...observations, positions, publicRequestReceipts: reader.stats().receipts, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, { firstParty: true, status: 'coverage-gap', surface: careers, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: reader.stats().requests, reportedTotal: null, indiaFacetCount: null,
      verifiedAt: typeof now === 'function' ? now() : now ?? new Date().toISOString(),
      reason: 'Current GMR Institute of Technology vacancy counts and complete role details are unverified.' })
  } catch (error) {
    signal?.throwIfAborted()
    const code = error?.cause?.code ?? error?.code ?? error?.name
    const publicRequestReceipts = reader.stats().receipts
    if (Number.isInteger(error?.httpStatus) && error.requestedUrl === requestedUrl && publicRequestReceipts.length) {
      Object.assign(publicRequestReceipts.at(-1), { status: error.httpStatus, finalUrl: error.responseUrl })
    }
    const sourceAudit = { source, publicRequestReceipts, companyGlobalTotal: null,
      companyIndiaTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
    if (retryableTransport.has(code) || terminalTransport.has(code) || code === 'TimeoutError') {
      sourceAudit.transportFailure = { requestedUrl, code }
      throw failure('Exact GMR Institute of Technology request failed before HTTP', { cause: error, code, transportCode: code,
        requestedUrl, abortRetries: terminalTransport.has(code), upstreamOutage: true, failureKind: 'network_or_timeout', sourceAudit })
    }
    if (error?.failureKind) {
      error.sourceAudit ??= sourceAudit
      throw error
    }
    throw failure('The current GMR Institute of Technology public vacancies could not be verified', { cause: error, requestedUrl, sourceAudit })
  } finally {
    reader.close()
  }
}
