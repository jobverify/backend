const terminal = (message, code, extra = {}) => Object.assign(new Error(message), {
  code, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false, ...extra,
})
const bounded = (value, maximum, label) => {
  const result = value ?? maximum
  if (!Number.isSafeInteger(result) || result < 1 || result > maximum) {
    throw terminal(`JM Baxi Heavy invalid ${label}`, 'JM_BAXI_INVALID_LIMIT', { failureKind: 'parser_or_contract_error' })
  }
  return result
}

// Five fixed source calls. Limits can be reduced by a caller, never raised.
// Injected callbacks retain their old return shapes and receive an optional signal.
export function createJmBaxiRead(options, receipts) {
  const caller = options.signal
  caller?.throwIfAborted()
  const timeoutMs = bounded(options.requestTimeoutMs, 15000, 'request timeout')
  const bodyLimit = bounded(options.maxBodyBytes, 4 * 1024 * 1024, 'body limit')
  const totalLimit = bounded(options.maxTotalBytes, 20 * 1024 * 1024, 'aggregate body limit')
  let total = 0, stopped = false
  const disposed = new WeakSet()
  const cancel = target => {
    if (!target || typeof target !== 'object' || disposed.has(target)) return
    disposed.add(target)
    try { Promise.resolve(target.cancel?.()).catch(() => {}) } catch { /* Disposal cannot delay termination. */ }
  }
  return async (url, kind, init, injected) => {
    caller?.throwIfAborted()
    if (stopped || receipts.length >= 5) throw terminal('JM Baxi Heavy request chain already stopped', 'JM_BAXI_REQUEST_LIMIT')
    const controller = new AbortController()
    const signal = caller ? AbortSignal.any([caller, controller.signal]) : controller.signal
    const clock = setTimeout(() => controller.abort(terminal('JM Baxi Heavy request deadline', 'JM_BAXI_REQUEST_TIMEOUT', { timeoutMs })), timeoutMs)
    let onAbort
    const aborted = new Promise((_, reject) => {
      onAbort = () => reject(signal.reason)
      signal.addEventListener('abort', onAbort, { once: true })
      if (signal.aborted) onAbort()
    })
    aborted.catch(() => {})
    const receipt = { requestedUrl: url, method: init.method || 'GET', injected: Boolean(injected),
      responseUrl: null, status: null, headers: {}, bodyComplete: false, bodyBytes: 0 }
    receipts.push(receipt)
    let response, reader
    const chunks = []
    try {
      signal.throwIfAborted()
      const pending = Promise.resolve().then(() => {
        signal.throwIfAborted()
        return injected ? injected(url, { ...init, signal }) : fetch(url, { ...init, signal })
      })
      pending.then(value => { if (!injected && signal.aborted) cancel(value?.body) }, () => {})
      const value = await Promise.race([pending, aborted])
      if (!injected) response = value
      signal.throwIfAborted()
      if (injected) {
        // These are parsed callback values, not captured native response bytes.
        const represented = kind === 'html' ? (typeof value === 'string' ? value : value?.html ?? '') : JSON.stringify(value)
        const bytes = Buffer.byteLength(String(represented ?? ''), 'utf8')
        if (bytes > bodyLimit || total + bytes > totalLimit) throw terminal('JM Baxi Heavy injected response exceeds byte bound', 'JM_BAXI_BODY_LIMIT')
        total += bytes
        receipt.bodyComplete = null
        receipt.representedBytes = bytes
        return value
      }
      receipt.responseUrl = response.url
      receipt.status = response.status
      receipt.headers = Object.fromEntries(['content-type', 'content-length', 'content-encoding', 'location']
        .map(key => [key, response.headers.get(key)]).filter(([, header]) => header !== null))
      if (kind === 'json' && !response.ok) {
        throw terminal(`HTTP ${response.status} for ${url}`, 'JM_BAXI_HTTP_ERROR', { httpStatus: response.status })
      }
      reader = response.body?.getReader()
      while (reader) {
        const part = await Promise.race([reader.read(), aborted])
        signal.throwIfAborted()
        if (part.done) break
        const bytes = Buffer.from(part.value)
        const retained = bytes.subarray(0, Math.max(0, Math.min(bodyLimit - receipt.bodyBytes, totalLimit - total)))
        if (retained.length) { chunks.push(retained); receipt.bodyBytes += retained.length; total += retained.length }
        if (retained.length !== bytes.length) throw terminal('JM Baxi Heavy response exceeds byte bound', 'JM_BAXI_BODY_LIMIT')
      }
      signal.throwIfAborted()
      receipt.bodyComplete = true
      const bytes = Buffer.concat(chunks)
      receipt.rawText = new TextDecoder().decode(bytes)
      receipt.bodyBase64 = bytes.toString('base64')
      if (kind === 'html') return { status: response.status, url: response.url,
        headers: { location: response.headers.get('location') }, html: receipt.rawText }
      try { return JSON.parse(receipt.rawText) } catch (cause) {
        throw terminal('JM Baxi Heavy invalid native JSON response', 'JM_BAXI_INVALID_JSON', { cause, failureKind: 'parser_or_contract_error' })
      }
    } catch (error) {
      stopped = true
      if (caller?.aborted) throw caller.reason
      const bytes = Buffer.concat(chunks)
      receipt.rawText = new TextDecoder().decode(bytes)
      receipt.bodyBase64 = bytes.toString('base64')
      const wrapped = new Error(error?.message || String(error), { cause: error })
      Object.assign(wrapped, { code: error?.code || 'JM_BAXI_REQUEST_FAILED',
        ...(error?.failureKind ? { failureKind: error.failureKind } : {}),
        abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
        requestedUrl: url, responseUrl: receipt.responseUrl, httpStatus: receipt.status,
        nativeResponse: receipt })
      // The original parser error remains the direct cause for malformed JSON.
      if (error?.code === 'JM_BAXI_INVALID_JSON') wrapped.cause = error.cause
      throw wrapped
    } finally {
      clearTimeout(clock)
      signal.removeEventListener('abort', onAbort)
      controller.abort()
      cancel(reader || response?.body)
      try { reader?.releaseLock?.() } catch { /* The retained prefix records interrupted reads. */ }
    }
  }
}
