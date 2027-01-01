import { setTimeout as delay } from 'node:timers/promises'
import { buildHttpError, isHttpAccessChallenge } from './fetch.js'
import { disposeResponseBody, disposeResponseReader } from '../shared/responseBodyDisposal.js'

// Only current, explicitly bound public career endpoints belong in allowedURL.
export const createBoundedPublicCareerTransport = ({ source, allowedURL, fetchImpl = globalThis.fetch,
  fetchText: injectedText, fetchJson: injectedJson, signal: callerSignal,
  timeoutMs = 180000, requestIntervalMs = 1000, plainTextScriptURL } = {}) => {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 180000
    || !Number.isSafeInteger(requestIntervalMs) || requestIntervalMs < 0
    || requestIntervalMs < 1000 && fetchImpl === globalThis.fetch && !injectedText && !injectedJson)
    throw Error(source + ' invalid public transport limits')
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(Error(source + ' source deadline exceeded')), timeoutMs)
  const signal = callerSignal ? AbortSignal.any([callerSignal, controller.signal]) : controller.signal
  const prior = new Map(), denied = new Set()
  let count = 0
  const fail = (message, status) => Object.assign(Error(source + ' public read: ' + message), { publicReadFailure: true, status })
  const read = async (url, options = {}, kind = 'html') => {
    const json = kind === 'json', jsonText = kind === 'json-text', script = kind === 'js'
    const accept = json ? 'application/json' : jsonText ? 'application/json,text/html,application/xhtml+xml'
      : script ? 'application/javascript' : 'text/html,application/xhtml+xml'
    signal.throwIfAborted()
    const target = new URL(url), method = options.method || 'GET'
    if (target.protocol !== 'https:' || target.username || target.password || target.port
      || !allowedURL(url, method, options.body) || ++count > 280) throw Error(source + ' request outside bounded public contract')
    if (denied.has(target.origin)) throw fail('origin already denied')
    const wait = requestIntervalMs - (Date.now() - (prior.get(target.origin) || 0))
    if (wait > 0) {
      try { await delay(wait, undefined, { signal }) }
      catch (error) { signal.throwIfAborted(); throw error }
    }
    prior.set(target.origin, Date.now())
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(20000)])
    let listener, response, reader, iterator, cleanupPromise, primaryFailure, hasPrimaryFailure = false, bodyComplete = false
    const cleanup = () => {
      // An abort may win before fetch settles. Do not memoize that empty cleanup:
      // the still-owned operation must dispose a response that arrives later.
      if (!response && !reader && !iterator) return Promise.resolve()
      if (cleanupPromise) return cleanupPromise
      cleanupPromise = (async () => {
        try {
          if (!bodyComplete) {
            if (reader) await disposeResponseReader(reader, { signal: requestSignal, bestEffort: true })
            else if (iterator) await disposeResponseReader({ cancel: () => iterator.return?.() }, { signal: requestSignal, bestEffort: true })
            else await disposeResponseBody(response, { signal: requestSignal, bestEffort: true })
          }
        } catch {
          // Bounded cleanup must preserve the observed failure or caller reason.
        } finally {
          try { reader?.releaseLock?.() } catch {}
        }
      })()
      return cleanupPromise
    }
    const operation = async () => {
      try {
        requestSignal.throwIfAborted()
        const injected = json ? injectedJson : injectedText
        if (injected) {
          const value = await injected(url, { ...options, signal: requestSignal })
          requestSignal.throwIfAborted()
          return value
        }
        response = await fetchImpl(url, { ...options, method, signal: requestSignal,
          headers: options.headers || { Accept: accept },
          credentials: 'omit', redirect: 'manual' })
        requestSignal.throwIfAborted()
        const challenge = isHttpAccessChallenge(response)
        if ([401,403,429,451].includes(response.status) || challenge) denied.add(target.origin)
        if (response.status !== 200 || challenge) {
          const error = Object.assign(buildHttpError(response, url), { publicReadFailure: true })
          if ([401,403,429,451].includes(response.status)) error.abortRetries = true
          throw error
        }
        if ((response.url || url) !== url) throw fail('unexpected final URL')
        const mime = response.headers.get('content-type') || ''
        const jsonMime = /(?:application|text)\/(?:[\w.+-]*\+)?json\b/i.test(mime)
        const htmlMime = /text\/html|application\/xhtml\+xml/i.test(mime)
        const acceptedMime = script ? /(?:application|text)\/(?:x-)?(?:java|ecma)script/i.test(mime)
          || url === plainTextScriptURL && /^text\/plain(?:\s*;|$)/i.test(mime)
          : ((json || jsonText) && jsonMime) || (!json && htmlMime)
        if (!acceptedMime) throw fail('unexpected response MIME')
        const body = response.body
        if (typeof body?.getReader === 'function') reader = body.getReader()
        else iterator = body?.[Symbol.asyncIterator]?.()
        if (!reader && !iterator) throw fail('response body stream missing')
        const chunks = []
        let size = 0
        for (;;) {
          requestSignal.throwIfAborted()
          const part = await (reader ? reader.read() : iterator.next())
          requestSignal.throwIfAborted()
          if (part.done) { bodyComplete = true; break }
          const chunk = part.value
          if (!(chunk instanceof Uint8Array)) throw fail('invalid response body chunk')
          if ((size += chunk.byteLength) > (script ? 16000000 : 4000000)) throw fail('response body limit')
          chunks.push(Buffer.from(chunk))
        }
        const text = Buffer.concat(chunks).toString('utf8')
        if (!json) return text
        try { return JSON.parse(text) } catch { throw fail('malformed public JSON') }
      } catch (error) {
        primaryFailure = error
        hasPrimaryFailure = true
        throw error
      } finally {
        await cleanup()
      }
    }
    try {
      return await Promise.race([Promise.resolve().then(operation), new Promise((_, reject) => {
        listener = () => reject(callerSignal?.aborted ? callerSignal.reason : hasPrimaryFailure ? primaryFailure : requestSignal.reason)
        requestSignal.addEventListener('abort', listener, { once: true })
        if (requestSignal.aborted) listener()
      })])
    } catch (error) {
      callerSignal?.throwIfAborted()
      if (hasPrimaryFailure && primaryFailure?.publicReadFailure) throw primaryFailure
      signal.throwIfAborted()
      if (requestSignal.aborted) throw fail('bounded request deadline exceeded')
      if (error?.name === 'TimeoutError' || error?.message === 'fetch failed') throw fail(error.message)
      throw error
    } finally {
      if (listener) requestSignal.removeEventListener('abort', listener)
      await cleanup()
    }
  }
  return { signal, fetchText: (url, options) => read(url, options, 'html'),
    fetchScript: (url, options) => read(url, options, 'js'),
    // Keep native JSON bytes available for sources with a reviewed legacy HTML MIME.
    fetchJsonText: (url, options) => read(url, options, 'json-text'),
    fetchJson: (url, options) => read(url, options, 'json'), close: () => { clearTimeout(timer); controller.abort() } }
}
