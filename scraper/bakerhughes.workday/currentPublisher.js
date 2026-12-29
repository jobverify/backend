import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { runRecruitmentBatchSource } from '../../scraper-support/utils/recruitmentBatch20261103.js'

const SOURCE = 'bakerhughes'
export const CAREERS_URL = 'https://careers.bakerhughes.com/global/en'

export function hasBakerHughesChallenge(html) {
  const doc = readNativeDocument(html), visible = readVisibleNativeDocument(html, { strict: true })
  const bodies = visible.nodes(node => node.tag === 'body')
  const scripts = doc.nodes(node => node.tag === 'script' && node.attrs.src)
  if (bodies.length !== 1 || visible.text(bodies[0]) || scripts.length !== 1 || doc.nodes(node => node.tag === 'base').length) return false
  const url = URL.parse(scripts[0].attrs.src, CAREERS_URL)
  return url?.origin === new URL(CAREERS_URL).origin && url.pathname === '/_Incapsula_Resource'
}

export async function runCurrentBakerHughes(options = {}) {
  const reader = createCurrentNativeReader(options, { source: SOURCE, admitted: [[CAREERS_URL, 'html']] })
  let opening
  try {
    opening = await reader.read(CAREERS_URL)
    if (hasBakerHughesChallenge(opening.body)) {
      throw Object.assign(new Error('Baker Hughes Careers returned an active access challenge'), {
        softFailure: true, httpStatus: opening.status, requestedUrl: CAREERS_URL, responseUrl: opening.url,
        failureKind: 'blocked_or_access_denied', accessChallenge: true, abortRetries: true, lifecycleCleanupAllowed: false,
        nativeCollectionEvidence: { source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
          companyGlobalTotal: null, companyIndiaTotal: null, response: {
            url: opening.url, status: opening.status, sha256: opening.sha256, bytes: Buffer.byteLength(opening.body),
          } },
      })
    }
  } finally {
    reader.close()
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  // Reuse the verified opening entity when the existing reader handles an
  // accessible publisher. This keeps the registered Careers read exact.
  let usedOpening = false
  return runRecruitmentBatchSource(SOURCE, { ...options, async fetchImpl(url, init) {
    if (url === CAREERS_URL && init.method === 'GET' && !usedOpening) {
      usedOpening = true
      const headers = new Headers(opening.headers)
      headers.delete('content-length')
      headers.delete('content-encoding')
      return Object.defineProperty(new Response(opening.body, { status: opening.status, headers }), 'url', { value: opening.url })
    }
    return fetchImpl(url, init)
  } })
}
