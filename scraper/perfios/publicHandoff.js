import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'

const denialStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const precursorPath = '/cdn-cgi/challenge-platform/scripts/precursor/main.js'

export function isPerfiosHandoffInterstitial(html) {
  if (!html.includes(precursorPath) || !html.includes('window.__CF$cv$params')) return false

  const document = readNativeDocument(html)
  const titles = document.nodes(node => node.tag === 'title')
  const bodies = document.nodes(node => node.tag === 'body')
  if (titles.length !== 1 || titles[0].raw?.trim() !== 'Perfios' || bodies.length !== 1 || document.text(bodies[0]) !== 'Perfios -') return false

  const declarations = document.nodes(node => node.tag === 'a' || node.tag === 'base' || node.tag === 'form'
    || node.tag === 'iframe' || node.tag.endsWith('-root') || node.tag === 'meta' && /^refresh$/i.test(node.attrs['http-equiv'] ?? ''))
  if (declarations.length) return false

  const scripts = document.nodes(node => node.tag === 'script')
  const candidates = scripts.filter(node => !node.attrs.src && !node.attrs.type && node.raw?.includes('window.__CF$cv$params')
    && node.raw.includes(precursorPath) && node.raw.includes('document.head.appendChild('))
  return candidates.length === 1 && scripts.every(node => node === candidates[0]
    || /^https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js(?:\/|$)/.test(node.attrs.src ?? ''))
}

export function guardPerfiosHandoff(fetchImpl, { publisherUrl, handoffUrl }) {
  return async (url, init) => {
    const entry = url === publisherUrl || url === handoffUrl
    const response = await fetchImpl(url, entry ? { ...init, credentials: 'omit' } : init)
    if (!entry || url !== response.url) return response

    if (isHttpAccessChallenge(response) || denialStatuses.has(response.status)) {
      await requireNativeHttpResponse(response, url, { context: 'Perfios public careers handoff', signal: init.signal })
    }
    if (url !== handoffUrl || response.status !== 200 || !/^text\/html\b/i.test(response.headers.get('content-type') ?? '')) return response
    if (!isPerfiosHandoffInterstitial(await response.clone().text())) return response

    await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
    init.signal?.throwIfAborted()
    const error = buildHttpError(response, url)
    error.message = `Perfios public careers handoff: branded access interstitial (HTTP ${response.status}) for ${url}`
    throw Object.assign(error, { accessChallenge: true, abortRetries: true, softFailure: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false, sourceScopeComplete: false,
    })
  }
}
