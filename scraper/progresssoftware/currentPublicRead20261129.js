import { types } from 'node:util'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { urlKey } from './native.js'

const home = 'https://www.progress.com/company/careers'
const listing = home + '/open-positions'
const prefix = listing + '/'
const limit = 4 * 1024 * 1024
const byteLength = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype), 'byteLength').get
const fail = message => Object.assign(Error('Progress Software current public read: ' + message), {
  abortRetries: true, failureKind: 'parser_or_contract_error', sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
})
const roleURL = value => {
  try {
    const url = new URL(value), decoded = decodeURIComponent(url.pathname)
    return url.href === value && url.origin === 'https://www.progress.com' && !url.username && !url.password
      && !url.port && !url.search && !url.hash && value.startsWith(prefix)
      && !decoded.slice(new URL(prefix).pathname.length).includes('/') && /-[a-z\d]{8}$/i.test(decoded)
  } catch { return false }
}

// Keep original HTTP identity through one explicitly observed same-role route
// canonicalization. A redirect cannot authorize another host, query or role.
export async function readProgressPublicPage(initial, { signal } = {}) {
  signal?.throwIfAborted()
  if (![home, listing].includes(initial) && !roleURL(initial)) throw fail('undeclared employer route')
  let url = initial
  for (let hop = 0; hop < 2; hop++) {
    let observedHTTPError
    const acquire = async (requested, init) => {
      const response = await fetch(requested, { ...init, credentials: 'omit', cache: 'no-store' })
      try {
        signal?.throwIfAborted()
        if (response.redirected !== false || response.url !== requested) throw fail('original response identity changed')
        const canonical = hop === 0 && roleURL(initial) && [301, 308].includes(response.status)
          && !isHttpAccessChallenge(response)
        if (!canonical) {
          try {
            await requireNativeHttpResponse({ status: response.status, url: response.url, headers: response.headers, body: null }, requested,
              { context: 'Progress Software current public read', signal: init.signal, callerSignal: signal })
          } catch (error) { observedHTTPError = error; throw error }
          if (!/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(response.headers.get('content-type') || ''))
            throw fail('unexpected original document MIME')
        }
        const body = response.body
        return { status: response.status, url: response.url, headers: response.headers,
          body: body === null ? null : { cancel: reason => body.cancel(reason), getReader() {
            const reader = body.getReader()
            let size = 0
            return { async read() {
              const part = await reader.read()
              if (!part.done && types.isUint8Array(part.value)) {
                const length = byteLength.call(part.value)
                if (length > limit - size) throw fail('original document byte limit exceeded')
                size += length
              }
              return part
            }, cancel: reason => reader.cancel(reason), releaseLock: () => reader.releaseLock() }
          } } }
      } catch (error) {
        disposeResponseBody(response, { bestEffort: true }).catch(() => {})
        signal?.throwIfAborted()
        throw error
      }
    }
    let packet
    try {
      packet = await boundedDeclaredPublicRead(url, { fetchImpl: acquire, signal,
        overflowError: fail('original document byte limit exceeded'), timeoutMs: 15000 })
    } catch (error) {
      signal?.throwIfAborted()
      if (observedHTTPError) throw observedHTTPError
      throw error
    }
    signal?.throwIfAborted()
    if ([301, 308].includes(packet.status)) {
      let target
      try { target = new URL(packet.headers.location, url).href } catch { throw fail('missing native canonical Location') }
      if (hop || !roleURL(initial) || !roleURL(target) || target === initial || urlKey(target) !== urlKey(initial))
        throw fail('unbound native canonical Location')
      url = target
      continue
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64'))
  }
  throw fail('excessive native canonical redirects')
}
