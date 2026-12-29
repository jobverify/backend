import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'

export const FINIX_CAREERS = 'https://finix.com/careers'
export const FINIX_BOARD = 'https://jobs.lever.co/finix'
const PUBLIC_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const ACCESS_STATUSES = new Set([401, 402, 403, 406, 407, 429, 451, 999])
export const isUnboundedFinixLocation = value => /^(?:remote|worldwide|anywhere|global)$/i.test(value)
const clean = value => typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : ''

function need(condition, message) {
  if (!condition) throw Object.assign(Error(`[finix] ${message}`), { softFailure: true, abortRetries: true,
    failureKind: 'coverage_gap', lifecycleCleanupAllowed: false, sourceScopeComplete: false })
}

export function finixRemoteEvidence(html, record) {
  const page = readNativeDocument(html)
  const { titles } = activeHead(html)
  need(titles.length === 1 && clean(titles[0]) === `Finix - ${clean(record.text)}`
    && page.nodes(node => node.tag === 'a' && node.attrs.href === FINIX_BOARD).length > 0, 'individual employer role identity changed')
  const canonicals = page.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  need(canonicals.length <= 1 && canonicals.every(node => node.attrs.href === record.hostedUrl), 'individual role canonical changed')
  const schemas = page.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').flatMap(node => {
    const value = JSON.parse(node.raw)
    return value?.['@graph'] ?? value
  }).filter(row => row?.['@type'] === 'JobPosting')
  need(schemas.length === 1 && clean(schemas[0].title) === clean(record.text) && schemas[0].hiringOrganization?.name === 'Finix'
    && (schemas[0].url == null || schemas[0].url === record.hostedUrl), 'individual structured role identity changed')
  const posting = schemas[0]
  const sites = Array.isArray(posting.jobLocation) ? posting.jobLocation : [posting.jobLocation]
  need(sites.every(site => site?.['@type'] === 'Place' && site.address?.['@type'] === 'PostalAddress' && clean(site.address.addressLocality)),
  'individual structured worksites changed')
  const all = [...new Set([record.categories.location, ...(record.categories.allLocations ?? [])].map(clean).filter(Boolean))].sort()
  const details = sites.map(site => ({ label: clean(site.address.addressLocality), country: clean(site.address.addressCountry) || null }))
  const observed = [...new Set(details.map(site => site.label))].sort()
  need(JSON.stringify(observed) === JSON.stringify(all), 'individual role and native feed location alternatives disagree')
  return { id: record.id, title: clean(record.text), url: record.hostedUrl, alternatives: details,
    remoteAlternatives: details.filter(site => isUnboundedFinixLocation(site.label)),
    applicantLocationRequirements: posting.applicantLocationRequirements == null ? null : 'declared',
    jobLocationType: clean(posting.jobLocationType) || null }
}

export function createFinixPublicReader({ fetchImpl = globalThis.fetch, signal } = {}) {
  const responses = []
  const read = async (url, mime) => {
    signal?.throwIfAborted()
    const receipt = { url, status: null, originalBodyComplete: false }
    responses.push(receipt)
    const reply = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 16000, overflowError: Error('[finix] Public response exceeded its byte limit'),
      fetchImpl: async (input, init) => {
        const response = await fetchImpl(input, { ...init, credentials: 'omit', headers: { ...init.headers, Accept: mime } })
        const location = response.headers.get('location')
        const challenge = isHttpAccessChallenge(response)
        const accountRedirect = location && URL.canParse(location, url)
          && /^\/(?:login|sign-in|authwall|checkpoint)(?:\/|$)/i.test(new URL(location, url).pathname)
        const terminal = challenge || ACCESS_STATUSES.has(response.status) || Boolean(accountRedirect)
        Object.assign(receipt, { status: response.status, finalUrl: response.url, location, challenge, terminal,
          retryAfter: response.headers.get('retry-after') })
        if (terminal || response.status !== 200 || response.url !== url) {
          void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
          throw Object.assign(Error(`[finix] Public HTTP ${response.status} for ${url}`), { status: response.status,
            requestUrl: url, accessChallenge: challenge, softFailure: true, abortRetries: true,
            failureKind: terminal ? 'blocked_or_access_denied' : 'coverage_gap', upstreamOutage: terminal,
            lifecycleCleanupAllowed: false, sourceScopeComplete: false, publishedResponse: receipt })
        }
        return response
      },
    })
    const bytes = Buffer.from(reply.bodyBase64, 'base64')
    const content = new TextDecoder('utf8', { fatal: true }).decode(bytes)
    if (mime === 'text/html' && (activeHead(content).titles.some(title => /^(?:just a moment|access denied|attention required|request blocked|sign in|verify (?:that )?you are human)/i.test(title))
        || /\b(?:_cf_chl_opt|challenge-running|challenge-form)\b/i.test(content.slice(0, 18000)))) {
      Object.assign(receipt, { challenge: true, terminal: true })
      throw Object.assign(Error('[finix] Public HTTP 200 contains an access challenge'), { status: 200, requestUrl: url,
        accessChallenge: true, softFailure: true, abortRetries: true, failureKind: 'blocked_or_access_denied', upstreamOutage: true,
        lifecycleCleanupAllowed: false, sourceScopeComplete: false, publishedResponse: receipt })
    }
    need((reply.headers['content-type'] ?? '').toLowerCase().split(';')[0].trim() === mime, 'public response media type changed')
    Object.assign(receipt, { originalBodyComplete: true, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    return content
  }
  return {
    responses,
    async publisher() {
      const html = await read(FINIX_CAREERS, 'text/html')
      const page = readNativeDocument(html)
      const canonical = page.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
      need(canonical.length === 1 && canonical[0].attrs.href === FINIX_CAREERS && activeHead(html).titles.includes('Fintech Careers at Finix | Finix')
        && page.nodes(node => node.tag === 'a' && node.attrs.href === FINIX_BOARD).length > 0, 'corporate publisher or active board declaration changed')
      const board = await read(FINIX_BOARD, 'text/html')
      need(activeHead(board).titles.length === 1 && activeHead(board).titles[0] === 'Finix', 'Lever board publisher changed')
      const pageLinks = readNativeDocument(board).nodes(node => node.tag === 'a' && node.attrs.href?.startsWith(`${FINIX_BOARD}/`))
      return [...new Set(pageLinks.map(node => node.attrs.href.slice(FINIX_BOARD.length + 1)).filter(id => PUBLIC_ID.test(id)))].sort()
    },
    async feed(url) { return JSON.parse(await read(url, 'application/json')) },
    async remote(record) { return finixRemoteEvidence(await read(record.hostedUrl, 'text/html'), record) },
  }
}
