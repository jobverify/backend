import { createCurrentNativeReader } from './boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from './boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../utils/inventoryEvidence.js'

export async function runCurrentPublisherHandoff(options, { source, urls, redirects, observe }) {
  const reader = createCurrentNativeReader(options, { source, admitted: urls.map(url => [url, 'html']),
    redirects, requestLimit: urls.length })
  const incomplete = { source, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
  const audit = () => ({ ...incomplete, originalResponses: reader.stats().receipts
    .map(({ requestedUrl, finalUrl, status, bytes, sha256 }) => ({ url: requestedUrl, finalUrl, status, bytes, sha256 })) })
  const requireScope = (condition, message) => {
    if (!condition) throw firstPartyFailure(source, message, { ...incomplete, failureKind: 'coverage_gap' })
  }

  const readDocument = async url => {
    const page = await reader.read(url)
    requireScope(page.status === 200, 'The exact publisher document is no longer available as HTML')
    const { titles, metas } = activeHead(page.body)
    const document = readNativeDocument(page.body)
    if (titles.some(title => /^(?:access denied|just a moment|verify you are human|request blocked|attention required)\b/i.test(title))
      || document.nodes(node => node.tag === 'form' && node.attrs.id === 'challenge-form').length > 0) {
      throw firstPartyFailure(source, 'The declared publisher returned an access challenge', {
        ...incomplete, status: page.status, httpStatus: page.status, requestedUrl: url, responseUrl: page.url,
        upstreamOutage: true, accessChallenge: true, failureKind: 'blocked_or_access_denied',
      })
    }
    return { titles, metas, document }
  }

  const requireRedirect = async (url, target, message) => {
    const page = await reader.read(url)
    requireScope(page.declaredTarget === target, message)
  }

  try {
    const { surface, reason, observations } = await observe({ readDocument, requireRedirect, requireScope })
    reader.check()
    const evidence = { ...audit(), ...observations }
    const jobs = []
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: evidence })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface, reason, firstParty: true,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: evidence.originalResponses.length,
      verifiedAt: options.now?.() ?? new Date().toISOString() })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', { configurable: true, value: audit() })
    }
    throw error
  } finally {
    reader.close()
  }
}

export function hasPublisherLink(document, from, target, label) {
  return document.nodes(node => node.tag === 'a' && node.attrs.href && label.test(document.text(node))
    && URL.canParse(node.attrs.href, from) && new URL(node.attrs.href, from).href === target).length > 0
}
