import {createHash} from 'node:crypto'
import {types} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {INDEX} from './currentProtocol20261120.js'

const failure = (message, fields = {}) => Object.assign(new Error('Webandcrafts native read: ' + message), {
  abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  failureKind: 'parser_or_contract_error', ...fields,
})
const need = (condition, message) => { if (!condition) throw failure(message) }
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const dispose = target => {
  try { Promise.resolve(target?.cancel?.()).catch(() => {}) } catch { /* Best effort; cancellation cannot extend a deadline. */ }
}
const disposeResponse = response => {
  try { dispose(response?.body) } catch { /* Rejected metadata may also have an unavailable body. */ }
}
const bounded = async (pending, signal) => {
  let listener
  try {
    return await Promise.race([pending, new Promise((_, reject) => {
      listener = () => reject(signal.reason)
      signal.addEventListener('abort', listener, {once: true})
      if (signal.aborted) listener()
    })])
  } finally { if (listener) signal.removeEventListener('abort', listener) }
}
const roleUrl = value => {
  try {
    const url = new URL(value)
    return url.href === value && url.origin === new URL(INDEX).origin && !url.username && !url.password
      && !url.search && !url.hash && /^\/careers\/job-openings\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url.pathname)
  } catch { return false }
}
const literalRedirect = (value, current, base) => {
  need(typeof value === 'string' && value.length > 0, 'native redirect Location missing')
  const target = new URL(value, current), admitted = new URL(base)
  need(['http:', 'https:'].includes(target.protocol) && target.hostname === admitted.hostname
    && target.pathname === admitted.pathname && !target.port && !target.username && !target.password
    && !target.hash, 'native redirect left the admitted role authority or path')
  return target.href
}
const challenge = text => /<title\b[^>]*>\s*(?:Just a moment|Attention Required|Access Denied|Security Verification)/i.test(text)
  || /(?:_Incapsula_Resource|incapsula incident id|cf-chl-|challenge-platform\/h\/)/i.test(text)

// Only the configured listing and its admitted literal role hrefs are read.
// A role may follow at most three exact same-role Location values. Publisher
// scripts and application controls are never executed by this transport.
export function createEmbeddedReader(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const injected = typeof options.fetchImpl === 'function' && options.fetchImpl !== globalThis.fetch
  const interval = options.requestIntervalMs ?? 1100, sourceMs = options.sourceTimeoutMs ?? 180000
  const requestMs = options.requestTimeoutMs ?? 20000, maxRequests = options.maxRequests ?? 180
  const maxBodyBytes = options.maxResponseBytes ?? 4 * 1024 * 1024
  const maxTotalBytes = options.maxAggregateBytes ?? 32 * 1024 * 1024
  need(typeof fetchImpl === 'function', 'native fetch unavailable')
  need(Number.isSafeInteger(interval) && interval >= 0 && interval <= 5000 && (injected || interval >= 1100), 'invalid pacing interval; live minimum is 1100ms')
  need(Number.isSafeInteger(sourceMs) && sourceMs > 0 && sourceMs <= 180000
    && Number.isSafeInteger(requestMs) && requestMs > 0 && requestMs <= 20000, 'invalid finite native deadlines')
  need(Number.isSafeInteger(maxRequests) && maxRequests > 0 && maxRequests <= 180
    && Number.isSafeInteger(maxBodyBytes) && maxBodyBytes > 0 && maxBodyBytes <= 4 * 1024 * 1024
    && Number.isSafeInteger(maxTotalBytes) && maxTotalBytes > 0 && maxTotalBytes <= 32 * 1024 * 1024, 'invalid finite native read or byte budget')
  need(injected || !options.monotonicNow && !options.wait, 'injected pacing controls require an explicit offline transport')
  need(!options.fetchText && !options.fetchJson && !options.fetchPage, 'original native Responses required')
  const clock = options.monotonicNow ?? (() => performance.now())
  const wait = options.wait ?? (milliseconds => delay(milliseconds, undefined, {signal}))
  need(typeof clock === 'function' && typeof wait === 'function', 'invalid native pacing controls')
  options.signal?.throwIfAborted()
  const owner = new AbortController(), sourceStarted = performance.now()
  const sourceExpired = new DOMException('Webandcrafts source deadline exceeded', 'TimeoutError')
  const sourceTimer = setTimeout(() => owner.abort(sourceExpired), sourceMs)
  const signal = options.signal ? AbortSignal.any([options.signal, owner.signal]) : owner.signal
  const admitted = new Map([[INDEX, INDEX]]), receipts = []
  let next = 0, total = 0, active = false, terminalReason = null, closed = false
  const retainFailureMetadata = (error, receipt) => {
    if (error && typeof error === 'object' && Object.isExtensible(error) && error !== options.signal?.reason) {
      error.status ??= Number.isInteger(receipt.status) ? receipt.status : null
      error.httpStatus ??= Number.isInteger(receipt.status) ? receipt.status : error.status
      error.requestedUrl ??= receipt.requestedUrl
      error.responseUrl ??= typeof receipt.url === 'string' ? receipt.url : null
    }
    return error
  }
  const check = () => {
    options.signal?.throwIfAborted()
    if (performance.now() - sourceStarted >= sourceMs && !owner.signal.aborted) owner.abort(sourceExpired)
    signal.throwIfAborted()
    if (terminalReason) throw terminalReason
    need(!closed, 'native reader is closed')
  }
  const stop = error => {
    if (!error?.nativeRoleUnavailable) terminalReason ??= error
    return error
  }
  const physical = async url => {
    check()
    need(receipts.length < maxRequests, 'finite native request budget exhausted')
    for (;;) {
      check()
      const remaining = next - clock()
      if (remaining <= 0) break
      await bounded(Promise.resolve().then(() => wait(Math.ceil(remaining))), signal)
    }
    check()
    const requestOwner = new AbortController(), started = performance.now()
    const expired = new DOMException('Webandcrafts request deadline exceeded', 'TimeoutError')
    const timer = setTimeout(() => requestOwner.abort(expired), requestMs)
    const requestSignal = AbortSignal.any([signal, requestOwner.signal])
    const requestCheck = () => {
      check()
      if (performance.now() - started >= requestMs && !requestOwner.signal.aborted) requestOwner.abort(expired)
      requestSignal.throwIfAborted()
    }
    const receipt = {requestedUrl: url, method: 'GET', startedAt: new Date().toISOString(), bodyComplete: false, bodyNotRead: true}
    receipts.push(receipt)
    const chunks = []
    let response, reader, completed = false, captured = 0, observed = 0
    try {
      requestCheck()
      let pending
      try {
        pending = Promise.resolve(fetchImpl(url, {method: 'GET', redirect: 'manual', credentials: 'omit',
          headers: {Accept: 'text/html,application/xhtml+xml'}, signal: requestSignal}))
      } finally { next = clock() + interval + (interval ? 1 : 0) }
      pending.then(value => { if (!response && requestSignal.aborted) disposeResponse(value) }, () => {})
      response = await bounded(pending, requestSignal)
      requestCheck()
      receipt.status = response?.status
      receipt.url = response?.url
      receipt.redirected = response?.redirected
      need(Number.isInteger(receipt.status) && receipt.url === url && receipt.redirected === false
        && typeof response?.headers?.get === 'function', 'original Response identity or redirect metadata differs')
      receipt.headers = Object.fromEntries(new Headers(response.headers))
      requestCheck()
      if ([301, 302, 303, 307, 308].includes(receipt.status)) {
        receipt.location = response.headers.get('location')
        receipt.bodyNotRead = true
        return {url, status: receipt.status, location: receipt.location, text: null, sha256: null}
      }
      if (receipt.status !== 200) {
        const denied = [202, 401, 402, 403, 406, 407, 429, 451].includes(receipt.status)
        throw failure('HTTP ' + receipt.status + (denied ? ' denied or unavailable' : ''), {
          status: receipt.status, nativeRoleUnavailable: [404, 410].includes(receipt.status),
          nativeUnavailable: denied || receipt.status >= 500,
          failureKind: denied ? 'blocked_or_access_denied' : receipt.status >= 500 ? 'network_or_timeout' : 'parser_or_contract_error',
        })
      }
      need(/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(response.headers.get('content-type') ?? ''), 'native HTML MIME differs')
      if (/challenge/i.test(response.headers.get('cf-mitigated') ?? '')) throw failure('native access challenge', {nativeUnavailable: true, failureKind: 'blocked_or_access_denied'})
      const length = response.headers.get('content-length')
      need(length == null || /^\d+$/.test(length) && Number(length) <= maxBodyBytes && Number(length) <= maxTotalBytes - total, 'declared original body exceeds finite byte budget')
      requestCheck()
      if (response.body) {
        need(typeof response.body.getReader === 'function', 'original byte reader unavailable')
        reader = response.body.getReader()
        receipt.bodyNotRead = false
        for (;;) {
          const part = await bounded(Promise.resolve().then(() => reader.read()), requestSignal)
          requestCheck()
          if (part.done) { completed = true; break }
          need(types.isUint8Array(part.value), 'original body byte chunk unavailable')
          observed += part.value.byteLength
          need(part.value.byteLength <= maxBodyBytes - captured && part.value.byteLength <= maxTotalBytes - total, 'original body exceeds finite byte budget')
          const chunk = Buffer.from(part.value)
          captured += chunk.length; total += chunk.length; chunks.push(chunk)
        }
      } else { completed = true; receipt.bodyNotRead = false }
      const bytes = Buffer.concat(chunks)
      const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes)
      requestCheck()
      if (challenge(text)) throw failure('native access challenge', {nativeUnavailable: true, failureKind: 'blocked_or_access_denied'})
      return {url, status: receipt.status, text, sha256: sha(bytes)}
    } catch (original) {
      const error = options.signal?.aborted ? options.signal.reason : original
      retainFailureMetadata(error, receipt)
      receipt.error = error?.message ?? String(error)
      receipt.errorName = error?.name ?? null
      if (error && typeof error === 'object' && Object.isExtensible(error)) {
        error.abortRetries = true
        if (error.name === 'TimeoutError' || error instanceof TypeError && error.message === 'fetch failed') {
          error.nativeUnavailable = true; error.failureKind = 'network_or_timeout'
        }
      }
      throw stop(error)
    } finally {
      clearTimeout(timer)
      const bytes = Buffer.concat(chunks)
      Object.assign(receipt, {bodyComplete: completed, bytes: captured, observedBytes: observed,
        sha256: captured || completed ? sha(bytes) : null, bodyBase64: bytes.toString('base64'),
        completedAt: new Date().toISOString()})
      if (!completed && !requestOwner.signal.aborted) requestOwner.abort(new DOMException('Native response discarded', 'AbortError'))
      if (reader && !completed) dispose(reader)
      else if (!reader && response && !completed) disposeResponse(response)
      try { reader?.releaseLock?.() } catch { /* A pending read may still own the lock. */ }
    }
  }
  return {
    receipts, signal, check,
    stats: () => ({requests: receipts.length, decodedBytes: total, sourceTimeoutMs: sourceMs, requestTimeoutMs: requestMs, requestIntervalMs: interval}),
    allowRole(url) { check(); need(roleUrl(url), 'role href is not an admitted native canonical URL'); admitted.set(url, url) },
    callback: callback => bounded(Promise.resolve().then(callback), signal),
    close() { closed = true; clearTimeout(sourceTimer); owner.abort(new DOMException('Native reader closed', 'AbortError')) },
    async read(url) {
      check()
      need(admitted.has(url) && !active, 'unbound or concurrent native URL read')
      active = true
      const base = admitted.get(url), seen = new Set(), readStart = receipts.length
      let current = url
      try {
        for (let redirects = 0; ; redirects++) {
          check()
          need(!seen.has(current), 'native redirect loop')
          seen.add(current)
          const packet = await physical(current)
          if (packet.status === 200) return packet
          need(base !== INDEX && redirects < 3, 'native redirect count or listing authority changed')
          const target = literalRedirect(packet.location, current, base)
          need(!seen.has(target), 'native redirect loop')
          admitted.set(target, base)
          current = target
        }
      } catch (error) { throw stop(retainFailureMetadata(error, receipts.length > readStart ? receipts.at(-1) : {requestedUrl: url})) }
      finally { active = false }
    },
  }
}
