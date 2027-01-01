import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const CAREERS_URL = 'https://www.slanglabs.in/'

export async function runPublisherDiscovery({ fetchImpl = globalThis.fetch, signal } = {}) {
  let firstParty = false
  let pagesFetched = 0
  let publishedCareerLinks = []
  let reason = 'The Slang Labs publisher is unavailable for a public inventory check'
  try {
    const response = await boundedDeclaredPublicGet(CAREERS_URL, {
      fetchImpl: (url, options) => fetchImpl(url, { ...options, credentials: 'omit' }),
      signal,
      timeoutMs: 12000,
      overflowError: new Error('The Slang Labs publisher exceeded the public page limit'),
    })
    if (response.status === 200 && response.url === CAREERS_URL
      && /^text\/html(?:\s*;|$)/i.test(response.headers['content-type'] ?? '')) {
      pagesFetched = 1
      const html = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(response.bodyBase64, 'base64'))
      const document = readNativeDocument(html)
      firstParty = activeHead(html).titles.some(title => /\bSlang Labs\b/i.test(title))
      if (firstParty) {
        const links = document.nodes(node => node.tag === 'a' && node.attrs.href
          && /^(?:careers?|current openings|job openings|open positions|join our team)$/i.test(document.text(node)))
        publishedCareerLinks = [...new Set(links.flatMap(link => {
          if (!URL.canParse(link.attrs.href, CAREERS_URL)) return []
          const url = new URL(link.attrs.href, CAREERS_URL)
          return url.protocol === 'https:' && !url.username && !url.password ? [url.href] : []
        }))]
        reason = publishedCareerLinks.length ? 'Slang Labs declares a careers link whose vacancy roster needs verification'
          : 'The Slang Labs publisher did not declare a public vacancy roster'
      } else reason = 'The public page did not establish the Slang Labs publisher identity'
    }
  } catch {
    signal?.throwIfAborted()
  }
  signal?.throwIfAborted()
  const jobs = attachInventoryEvidence([], { status: 'coverage-gap', surface: CAREERS_URL, firstParty,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: firstParty ? new Date().toISOString() : null, reason })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source: 'slanglabs', sourceScopeComplete: false, lifecycleCleanupAllowed: false, publishedCareerLinks,
  } })
  return jobs
}
