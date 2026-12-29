import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const productUrl = 'https://www.qualcomm.com/data-center'
const productTitle = 'Qualcomm Data Center Products | Qualcomm Dragonfly'

function requirePublisher(condition, reason) {
  if (!condition) throw Object.assign(Error(`Alphawave Semi India publisher: ${reason}`), {
    failureKind: 'source_changed', softFailure: true, abortRetries: true,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

async function readPublisher(url, { signal, fetchImpl, allowRedirect = false }) {
  const original = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 15000,
    overflowError: Error('Alphawave Semi India public publisher exceeded the byte limit'),
    fetchImpl: async (requested, init) => {
      const response = await fetchImpl(requested, { ...init, credentials: 'omit', cache: 'no-store' })
      if (allowRedirect && response.status === 301 && response.url === requested && !isHttpAccessChallenge(response)) {
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        return { url: response.url, status: response.status, headers: response.headers, body: null }
      }
      try {
        await requireNativeHttpResponse(response, requested, { context: 'Alphawave Semi India public publisher', signal: init.signal, callerSignal: signal })
      } catch (error) {
        if (error.status === 202) error.abortRetries = true
        throw error
      }
      return response
    },
  })
  if (original.status === 301) return { url, status: 301, location: original.headers.location ?? null }
  requirePublisher(/^text\/html\b/i.test(original.headers['content-type'] || ''), 'expected HTML')
  const bytes = Buffer.from(original.bodyBase64, 'base64')
  return { url, status: 200, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, text: bytes.toString('utf8') }
}

export async function readCurrentAlphawavePublisher({ careersUrl, boardUrl, signal, fetchImpl }) {
  const original = await readPublisher(careersUrl, { signal, fetchImpl, allowRedirect: true })
  if (original.status === 200) {
    const page = readNativeDocument(original.text)
    const title = activeHead(original.text).titles
    requirePublisher(title.length === 1 && /\bAlphawave Semi\b/.test(title[0]) && !page.nodes((node) => node.tag === 'base').length,
      'the original careers identity changed')
    requirePublisher(page.nodes((node) => node.tag === 'a' && node.attrs.href && page.text(node))
      .some((node) => node.attrs.href === boardUrl), 'the registered India job board lacks a current declaration')
    return null
  }

  requirePublisher(original.location === productUrl, 'the published redirect target changed')
  const product = await readPublisher(productUrl, { signal, fetchImpl })
  const title = activeHead(product.text).titles
  const document = readNativeDocument(product.text)
  const canonical = document.nodes((node) => node.tag === 'link' && node.attrs.rel === 'canonical')
  requirePublisher(title.length === 1 && title[0] === productTitle && canonical.length === 1 && canonical[0].attrs.href === productUrl,
    'the declared product destination changed')
  const jobs = []
  const { text: _html, ...destination } = product
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: 'alphawavesemiindia', responses: [original, destination], parentProductTitle: productTitle,
    historicalWorkdayBoard: boardUrl, currentWorkdayAuthorityVerified: false, companyIndiaTotal: null, companyGlobalTotal: null,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: careersUrl, firstParty: false,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 2, verifiedAt: new Date().toISOString(),
    reason: 'The registered Alphawave Semi India Careers URL currently declares a Qualcomm product destination. India vacancy scope is unverified.',
  })
}
