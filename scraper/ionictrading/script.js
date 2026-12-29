import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { IONIC_TRADING_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_JOBS_SIGNAL_PATTERN =
  /\b(careers?|jobs?|current openings|open positions|apply now|search jobs|job openings)\b/i
const HOMEPAGE_TITLE_PATTERN = /^Ionic(?:\s*-\s*Trading Solutions API)?$/i
const DOCUMENTATION_URL_PATTERN = /^https:\/\/dev\.api\.ionic\.trade\/(?:docs\/?)?$/i

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const COMPANY_DOMAIN = PROVIDER_METADATA.companyDomain
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const DOCUMENTATION_URL = PROVIDER_METADATA.documentationUrl
export const VERIFIED_AT = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const ADJACENT_ROUTE_URLS = [...PROVIDER_METADATA.adjacentRouteUrls]

const readLinks = document => document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string')
  .map(node => ({ href: node.attrs.href, label: document.text(node) || node.attrs['aria-label'] || '' }))

const linksRecruitment = links => links.some(({ label, href }) => PUBLIC_JOBS_SIGNAL_PATTERN.test(label + ' ' + href))
const bodyText = document => document.nodes(node => node.tag === 'body').map(node => document.text(node)).join(' ')

const inspectHomepage = html => {
  const page = String(html ?? '')
  const { titles } = activeHead(page)
  if (titles.length !== 1 || !HOMEPAGE_TITLE_PATTERN.test(titles[0])) return null
  const document = readVisibleNativeDocument(page)
  const links = readLinks(document)
  const text = bodyText(document)
  const docs = links.find(({ label, href }) => label === 'View Documentation' && DOCUMENTATION_URL_PATTERN.test(href))
  if (!docs || !text.includes('Solana Trading Infrastructure') || !text.includes('Real-time Trading Data for Solana')
    || !text.includes('Access live market data, historical charts, holder analytics, and trader insights')) return null
  return { documentationUrl: docs.href, recruitmentLinked: linksRecruitment(links) }
}

export const hasOfficialHomepageSignal = (html = '') => inspectHomepage(html) !== null

export const hasLinkedPublicJobsSurface = (html = '') => linksRecruitment(readLinks(readVisibleNativeDocument(String(html ?? ''))))

export const isExpectedUnavailableSurface = (surface = {}) =>
  ['timeout', 'dns', 'network'].includes(surface?.errorKind)
  && !Number.isInteger(surface?.status)
  && surface?.html == null

export const isUnexpectedReachableSurface = (surface = {}) => surface?.status === 200
  && PUBLIC_JOBS_SIGNAL_PATTERN.test(bodyText(readVisibleNativeDocument(surface.html || '')))

const publisherGap = (reason, verifiedAt = null) => ({
  status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: verifiedAt !== null, listingComplete: false,
  lifecycleCleanupAllowed: false, pagesFetched: verifiedAt === null ? 0 : 1,
  reportedTotal: null, indiaFacetCount: null, verifiedAt, reason,
})

const publisherFailure = (message, failureKind, { cause, ...details } = {}) => Object.assign(
  new Error(message, cause ? { cause } : undefined),
  { softFailure: true, failureKind, inventoryEvidence: publisherGap(message), lifecycleCleanupAllowed: false, ...details },
)

const defaultProbeUrl = async (url, { signal, fetchImpl }) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    timeoutMs: 15000,
    overflowError: publisherFailure('Ionic Trading homepage exceeds the public read byte limit', 'source_identity_unverified', { abortRetries: true }),
    fetchImpl: (request, init) => fetchImpl(request, { ...init, credentials: 'omit', cache: 'no-store' }),
  })
  const headers = new Headers(response.headers)
  const html = response.status === 200 && /^text\/html(?:;|$)/i.test(headers.get('content-type') || '')
    ? Buffer.from(response.bodyBase64, 'base64').toString('utf8')
    : null
  return { url, finalUrl: response.url, status: response.status, headers, html }
}

export const createIonicTradingScraper = () => ({
  async run({ probeUrl = defaultProbeUrl, fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
    signal?.throwIfAborted()
    let homepage
    try {
      homepage = await probeUrl(HOMEPAGE_URL, { signal, fetchImpl })
    } catch (error) {
      signal?.throwIfAborted()
      if (error?.name === 'TimeoutError') {
        throw publisherFailure('Ionic Trading configured homepage timed out', 'network_or_timeout', { cause: error, upstreamOutage: true })
      }
      throw error
    }
    signal?.throwIfAborted()

    if (isExpectedUnavailableSurface(homepage)) {
      throw publisherFailure('Ionic Trading configured homepage is unavailable', 'network_or_timeout', { upstreamOutage: true })
    }
    const status = homepage?.status
    if ([401, 402, 403, 406, 407, 429, 451].includes(status)
      || isHttpAccessChallenge({ headers: new Headers(homepage?.headers) })) {
      throw publisherFailure('Ionic Trading public homepage access is restricted', 'blocked_or_access_denied', {
        status, upstreamOutage: true, abortRetries: true,
      })
    }
    if (status === 202 || status >= 500) {
      throw publisherFailure('Ionic Trading public homepage returned HTTP ' + status,
        status === 202 ? 'upstream_response_pending' : 'network_or_timeout', { status, upstreamOutage: true })
    }

    const publisher = status === 200 && homepage.finalUrl === HOMEPAGE_URL && typeof homepage.html === 'string'
      ? inspectHomepage(homepage.html)
      : null
    if (!publisher || publisher.recruitmentLinked) {
      throw publisherFailure('Ionic Trading verified homepage requires a current recruitment authority review', 'source_identity_unverified', {
        status, abortRetries: true,
      })
    }

    const jobs = attachInventoryEvidence([], publisherGap('product-documentation-navigation-with-unknown-vacancy-inventory', now()))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {
      configurable: true,
      value: {
        source: SOURCE, officialPublisherUrl: HOMEPAGE_URL, declaredDocumentationUrl: publisher.documentationUrl,
        sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
      },
    })
    return jobs
  },
})

export const run = async (options = {}) => createIonicTradingScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
