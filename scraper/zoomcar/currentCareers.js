import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'

const SOURCE = 'zoomcar'
const BOARD = 'https://www.linkedin.com/company/zoomcar-india-pvt-ltd-/jobs'
const PROFILE = 'https://in.linkedin.com/company/zoomcar-india-pvt-ltd-'
const NAMED_JOBS = 'https://www.linkedin.com/jobs/zoomcar-jobs?trk=organization_guest_linkster_link'
const ACCESS_LOCATION = /\/(?:authwall|checkpoint|login|sign-in|signin|sso|signup)(?:[/?#]|$)/i

function publisherDocument(html, title, url) {
  const document = readNativeDocument(html)
  const titles = activeHead(html).titles
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (titles.length !== 1 || titles[0] !== title || canonicals.length !== 1 || canonicals[0].attrs.href !== url
    || document.nodes(node => node.tag === 'base').length) {
    throw firstPartyFailure(SOURCE, 'The current public Zoomcar publisher identity changed', { failureKind: 'surface_drift_or_fail_closed', requestedUrl: url })
  }
  return document
}

function careersDeclaration(html, url) {
  const document = publisherDocument(html, 'Careers at Zoomcar | Join Our Team in India', url)
  const links = document.nodes(node => node.tag === 'a' && document.text(node) === 'Join Us')
  if (!links.length || links.some(link => link.attrs.href !== BOARD)) {
    throw firstPartyFailure(SOURCE, 'The current Zoomcar Join Us declaration changed', { failureKind: 'coverage_gap', requestedUrl: url })
  }
  return { requestedUrl: url, declaredEmployerBoard: BOARD, declarationCopies: links.length, qualifiedVacancyCount: null }
}

export async function runCurrentZoomcar(options, careersUrl) {
  const request = options.fetchImpl ?? globalThis.fetch
  const deadline = AbortSignal.timeout(options.sourceTimeoutMs ?? 75_000)
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline
  const receipts = []
  const sourceAudit = { source: SOURCE, publicRequestReceipts: receipts, companyGlobalTotal: null, companyIndiaTotal: null,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false }
  const failure = (message, fields = {}) => firstPartyFailure(SOURCE, message, { sourceAudit, sourceScopeComplete: false,
    failureKind: 'coverage_gap', ...fields })
  const read = async (url, expectedRedirect) => {
    signal.throwIfAborted()
    const receipt = { requestedUrl: url, method: 'GET', requestedAt: new Date().toISOString(), bodyComplete: false }
    receipts.push(receipt)
    const original = await boundedDeclaredPublicGet(url, { signal, timeoutMs: options.requestTimeoutMs ?? 15_000,
      overflowError: failure('Current public Zoomcar response exceeded its bounded body size', { requestedUrl: url }),
      fetchImpl: async (requested, init) => {
        const response = await request(requested, { ...init, credentials: 'omit', cache: 'no-store' })
        const location = response.headers.get('location')
        Object.assign(receipt, { status: response.status, responseUrl: response.url, location,
          contentType: response.headers.get('content-type'), retryAfter: response.headers.get('retry-after') })
        if ([423, 999].includes(response.status) || response.headers.get('x-vercel-mitigated') === 'challenge' || ACCESS_LOCATION.test(location ?? '')) {
          const error = buildHttpError(response, requested)
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw Object.assign(error, { abortRetries: true, softFailure: true, upstreamOutage: true,
            failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false, sourceScopeComplete: false })
        }
        if (expectedRedirect && response.status === 301 && response.url === url && !response.redirected
          && !isHttpAccessChallenge(response) && location && URL.canParse(location, url) && new URL(location, url).href === expectedRedirect) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          return { status: response.status, url: response.url, headers: response.headers, body: null }
        }
        await requireNativeHttpResponse(response, requested, { context: 'Active Zoomcar hiring declaration', signal: init.signal, callerSignal: options.signal })
        if (expectedRedirect) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw failure('The exact Zoomcar employer jobs redirect changed', { requestedUrl: url, status: response.status, failureKind: 'surface_drift_or_fail_closed' })
        }
        return response
      },
    })
    if (expectedRedirect) return null
    if (!/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(original.headers['content-type'] ?? '')) {
      throw failure('Unexpected public Zoomcar response MIME', { requestedUrl: url, status: original.status })
    }
    const bytes = Buffer.from(original.bodyBase64, 'base64')
    Object.assign(receipt, { bodyComplete: true, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  }

  try {
    const opening = careersDeclaration(await read(careersUrl), careersUrl)
    const closing = careersDeclaration(await read(careersUrl), careersUrl)
    if (!isDeepStrictEqual(opening, closing)) throw failure('Opening and closing Zoomcar careers declarations changed', { requestedUrl: careersUrl })
    sourceAudit.employerDeclaration = opening
    await read(BOARD, PROFILE)
    const profile = publisherDocument(await read(PROFILE), 'Zoomcar | LinkedIn', PROFILE)
    const heading = profile.nodes(node => node.tag === 'h1' && /^Zoomcar$/i.test(profile.text(node)))
    const jobs = profile.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string' && URL.canParse(node.attrs.href, PROFILE)
      && new URL(node.attrs.href, PROFILE).href === NAMED_JOBS && /^Zoomcar jobs$/i.test(profile.text(node)))
    if (heading.length !== 1 || jobs.length !== 1) throw failure('The verified Zoomcar profile or its named jobs declaration changed', { requestedUrl: PROFILE })
    sourceAudit.profileDeclaration = { url: PROFILE, declaredJobs: NAMED_JOBS, qualifiedVacancyCount: null }
    await read(NAMED_JOBS)
    throw failure('The named Zoomcar jobs response requires current employer-specific vacancy qualification', { requestedUrl: NAMED_JOBS })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error instanceof Error && Object.isExtensible(error)) error.sourceAudit ??= sourceAudit
    throw error
  }
}
