import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'

function unqualified(reason) {
  return Object.assign(Error(`GGK Technologies current publisher: ${reason}`), {
    softFailure: true, abortRetries: true, failureKind: 'source_inventory_unavailable',
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

export async function readCurrentGgkPublisher({ homepageUrl, redirectTargetUrl, signal, fetchImpl = fetch }) {
  const get = (url, handler) => boundedDeclaredPublicGet(url, { signal, timeoutMs: 15000,
    overflowError: unqualified('public response exceeded the byte limit'),
    fetchImpl: async (input, init) => handler(await fetchImpl(input, { ...init, credentials: 'omit', cache: 'no-store' }), input, init.signal),
  })

  const redirect = await get(homepageUrl, async (response, url, requestSignal) => {
    if (response.status !== 301 || response.url !== url || response.headers.get('location') !== redirectTargetUrl
      || isHttpAccessChallenge(response)) {
      await requireNativeHttpResponse(response, url, { context: 'GGK Technologies public handoff', signal: requestSignal, callerSignal: signal })
      await disposeResponseBody(response, { signal: requestSignal, bestEffort: true })
      throw unqualified('the reviewed public redirect changed')
    }
    await disposeResponseBody(response, { signal: requestSignal, bestEffort: true })
    return { status: response.status, url: response.url, headers: response.headers, body: null }
  })

  const destination = await get(redirectTargetUrl, async (response, url, requestSignal) => {
    await requireNativeHttpResponse(response, url, { context: 'GGK Technologies redirected publisher', signal: requestSignal, callerSignal: signal })
    if (!/^text\/html\b/i.test(response.headers.get('content-type') ?? '')) {
      await disposeResponseBody(response, { signal: requestSignal, bestEffort: true })
      throw unqualified('destination response is no longer HTML')
    }
    return response
  })
  const body = Buffer.from(destination.bodyBase64, 'base64')
  return { status: destination.status, url: destination.url, html: body.toString('utf8'), publicReceipts: [
    { url: redirect.url, status: redirect.status, location: redirect.headers.location, bodyRead: false },
    { url: destination.url, status: destination.status, bytes: body.length, sha256: createHash('sha256').update(body).digest('hex') },
  ] }
}
