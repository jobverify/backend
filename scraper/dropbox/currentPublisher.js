import { createHash } from 'node:crypto'
import { createHTMLTransport } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE = 'dropbox'
export const DROPBOX_HOME = 'https://www.dropbox.com/'
export const DROPBOX_JOBS_ENTRY = 'https://jobs.dropbox.com/'
export const DROPBOX_CAREERS = 'https://www.dropbox.jobs/'
const redirects = new Set([301, 302, 307, 308])
const failure = (message, details = {}) => Object.assign(new Error(`Dropbox current publisher: ${message}`), {
  softFailure: true, failureKind: 'source_identity_unverified', abortRetries: true, lifecycleCleanupAllowed: false, ...details,
})
const requirePublisher = (condition, message) => { if (!condition) throw failure(message) }

function readOfficialJobsDeclaration(html) {
  const head = activeHead(html), original = readNativeDocument(html), doc = readVisibleNativeDocument(html, { strict: true })
  const canonicals = original.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const links = doc.nodes(node => node.tag === 'a' && doc.text(node) === 'Jobs' && node.attrs.href)
  requirePublisher(head.titles.length === 1 && /^Dropbox\b/i.test(head.titles[0]) && canonicals.length === 1
    && canonicals[0] === DROPBOX_HOME && !original.nodes(node => node.tag === 'base').length && links.length > 0
    && links.every(node => new URL(node.attrs.href, DROPBOX_HOME).href === DROPBOX_JOBS_ENTRY), 'current official Jobs declaration changed')
  return DROPBOX_JOBS_ENTRY
}

export async function runCurrentDropbox({ signal: caller, sourceTimeoutMs = 90000, fetchImpl = globalThis.fetch } = {}) {
  caller?.throwIfAborted()
  requirePublisher(Number.isSafeInteger(sourceTimeoutMs) && sourceTimeoutMs > 0 && sourceTimeoutMs <= 120000, 'invalid source deadline')
  const signal = AbortSignal.any([...(caller ? [caller] : []), AbortSignal.timeout(sourceTimeoutMs)])
  const responses = [], admitted = new Set([DROPBOX_HOME])
  let authoredJobsUrl = null, resolvedCareersUrl = null
  const audit = () => ({ source: SOURCE, recordKind: 'hiring-signals', observedRecordCount: authoredJobsUrl ? 1 : 0,
    observedVacancyCount: 0, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null,
    lifecycleCleanupAllowed: false, authoredJobsUrl, resolvedCareersUrl, responses })
  const transport = createHTMLTransport({ validateURL: url => requirePublisher(admitted.has(url), 'read is outside the declared public publisher') }, {
    signal, fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, { ...init, cache: 'no-store' })
      responses.push({ url, status: response.status, finalUrl: response.url, location: response.headers.get('location'),
        retryAfter: response.headers.get('retry-after'), bodyComplete: false })
      if (url === authoredJobsUrl && response.url === url && redirects.has(response.status) && !isHttpAccessChallenge(response)) {
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        const headers = new Headers(response.headers)
        headers.delete('content-length')
        return { status: response.status, url: response.url, headers, body: null }
      }
      await requireNativeHttpResponse(response, url, { context: 'Dropbox current publisher', signal: init.signal, callerSignal: caller ?? null })
      return response
    },
  })
  async function read(url) {
    const packet = await transport(url)
    if (redirects.has(packet.status)) return packet
    requirePublisher(packet.body.length && /^text\/html(?:;|$)/i.test(packet.headers['content-type'] ?? ''), 'unexpected public publisher format')
    const html = new TextDecoder('utf-8', { fatal: true }).decode(packet.body)
    Object.assign(responses.at(-1), { bodyComplete: true, bytes: packet.body.length, sha256: createHash('sha256').update(packet.body).digest('hex') })
    if (activeHead(html).titles.some(title => /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))) {
      throw failure('public publisher access challenge', { httpStatus: packet.status, requestUrl: url, accessChallenge: true,
        failureKind: 'blocked_or_access_denied', upstreamOutage: true })
    }
    return { ...packet, html }
  }

  try {
    authoredJobsUrl = readOfficialJobsDeclaration((await read(DROPBOX_HOME)).html)
    admitted.add(authoredJobsUrl)
    const entry = await read(authoredJobsUrl)
    let current = entry
    if (redirects.has(entry.status)) {
      const advertised = new URL(entry.headers.location ?? '', authoredJobsUrl).href
      requirePublisher(advertised === DROPBOX_CAREERS, 'declared first-party Careers redirect changed')
      resolvedCareersUrl = advertised
      admitted.add(resolvedCareersUrl)
      current = await read(resolvedCareersUrl)
    } else resolvedCareersUrl = authoredJobsUrl
    requirePublisher(activeHead(current.html).titles.some(title => /\bDropbox\b/i.test(title)), 'current Careers publisher identity changed')
    const jobs = [], evidence = audit()
    attachSourceObservationEvidence(jobs, evidence)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: evidence })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: resolvedCareersUrl, firstParty: true,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: responses.length, reportedTotal: null, indiaFacetCount: null,
      verifiedAt: new Date().toISOString(), reason: 'current-dropbox-careers-publisher-with-unverified-native-vacancy-inventory' })
  } catch (error) {
    if (!caller?.aborted && error && typeof error === 'object' && Object.isExtensible(error)) error.nativeCollectionEvidence = audit()
    throw error
  }
}
