import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { WALMART_INDIA_BOARD_URL, WALMART_INDIA_PUBLISHER_URL } from './catalog.js'

const ACCESS_STATUSES = new Set([401, 403, 407, 429, 451])
const HTML = /^text\/html(?:;|$)/i

async function readPage(url, { fetchImpl, signal }) {
  const reply = await boundedDeclaredPublicGet(url, {
    signal,
    timeoutMs: 15000,
    overflowError: Error('Walmart public recruiting page exceeded the response size limit'),
    fetchImpl: async (request, options) => {
      const response = await fetchImpl(request, { ...options, credentials: 'omit' })
      try {
        if (response.status !== 200 || isHttpAccessChallenge(response)) {
          const error = buildHttpError(response, url)
          Object.assign(error, {
            abortRetries: true,
            softFailure: true,
            upstreamOutage: true,
            failureKind: error.failureKind ?? (ACCESS_STATUSES.has(response.status)
              ? 'blocked_or_access_denied'
              : 'upstream_http_error'),
            lifecycleCleanupAllowed: false,
            sourceScopeComplete: false,
          })
          throw error
        }
        if (response.url !== url || !HTML.test(response.headers.get('content-type') ?? '')) {
          throw Object.assign(Error('Walmart public recruiting page URL or response type changed'), {
            softFailure: true,
            abortRetries: true,
            failureKind: 'surface_drift_or_fail_closed',
          })
        }
        return response
      } catch (error) {
        await disposeResponseBody(response, { bestEffort: true })
        throw error
      }
    },
  })
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(reply.bodyBase64, 'base64'))
}

function hasIndiaCareersDeclaration(html) {
  const document = readNativeDocument(html)
  const title = activeHead(html).titles
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const employer = document.nodes(node => /^h[1-4]$/.test(node.tag)
    && document.text(node) === 'Walmart Global Tech in India')
  const declarations = document.nodes(node => node.tag === 'a' && node.attrs.href
    && document.text(node) === 'Global Tech India Careers Website')
  return title.length === 1 && title[0] === 'Walmart in India'
    && canonical.length === 1 && canonical[0].attrs.href === WALMART_INDIA_PUBLISHER_URL
    && document.nodes(node => node.tag === 'base').length === 0
    && employer.length > 0
    && declarations.length === 1 && declarations[0].attrs.href === WALMART_INDIA_BOARD_URL
}

const coverageHold = (surface, pagesFetched, reason) => attachInventoryEvidence([], {
  status: 'coverage-gap',
  surface,
  firstParty: true,
  listingComplete: false,
  pagesFetched,
  reportedTotal: null,
  indiaFacetCount: null,
  verifiedAt: new Date().toISOString(),
  reason,
})

export async function runCurrentWalmartIndia({ fetchImpl = globalThis.fetch, signal } = {}) {
  const publisher = await readPage(WALMART_INDIA_PUBLISHER_URL, { fetchImpl, signal })
  if (!hasIndiaCareersDeclaration(publisher)) {
    return coverageHold(WALMART_INDIA_PUBLISHER_URL, 1, 'walmart-india-publisher-declaration-changed')
  }
  await readPage(WALMART_INDIA_BOARD_URL, { fetchImpl, signal })
  return coverageHold(WALMART_INDIA_BOARD_URL, 2, 'walmart-india-board-native-inventory-unverified')
}
