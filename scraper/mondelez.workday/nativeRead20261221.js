import { setTimeout as delay } from 'node:timers/promises';
import { HOME, hash, need } from './nativeAuthority20261221.js';

const timeout = (message, milliseconds) => Object.assign(new Error(message), { name: 'TimeoutError', code: 'ETIMEDOUT', timeoutMs: milliseconds });
const bound = (value, fallback, minimum = 1) => {
  const result = value ?? fallback;
  need(Number.isSafeInteger(result) && result >= minimum && result <= fallback, 'invalid source limit'); return result;
};
const mimeFor = { html: /^text\/html(?:\s*;\s*charset\s*=\s*"?utf-?8"?)?\s*$/i,
  javascript: /^(?:application|text)\/(?:javascript|ecmascript)(?:\s*;\s*charset\s*=\s*"?utf-?8"?)?\s*$/i,
  json: /^application\/(?:json|[a-z0-9.+-]+\+json)(?:\s*;\s*charset\s*=\s*"?utf-?8"?)?\s*$/i };
const accepts = { html: 'text/html', javascript: 'application/javascript,text/javascript', json: 'application/json' };
export function createMondelezRead(options, receipts) {
  const requestMs = bound(options.requestTimeoutMs, 15000), budgetMs = bound(options.budgetMs, 300000);
  const maxRequests = bound(options.maxRequests, 154), bodyLimit = bound(options.maxBodyBytes, 4000000), totalLimit = bound(options.maxTotalBytes, 32000000);
  need(!options.testIO || typeof options.fetchImpl === 'function', 'test clock requires explicit isolated fetch');
  const monotonic = options.testIO?.monotonic || (() => performance.now());
  const sleep = options.testIO?.sleep || ((milliseconds, signal) => delay(milliseconds, undefined, { signal }));
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  need(typeof fetchImpl === 'function' && typeof monotonic === 'function' && typeof sleep === 'function', 'invalid public reader');
  const controller = new AbortController(), signal = options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal;
  const budget = setTimeout(() => controller.abort(timeout('Mondelez source deadline', budgetMs)), budgetMs);
  const allowed = new Set([`GET html ${HOME}`]), disposed = new WeakSet();
  let last = -Infinity, stopped = false, total = 0;
  const cancel = target => {
    if (!target || typeof target !== 'object' || disposed.has(target)) return;
    disposed.add(target);
    try { Promise.resolve(target.cancel?.()).catch(() => {}); } catch { /* Disposal never delays the terminal result. */ }
  };
  const interrupted = abortSignal => {
    let listener;
    const promise = new Promise((_, reject) => {
      listener = () => reject(abortSignal.reason);
      abortSignal.addEventListener('abort', listener, { once: true });
      if (abortSignal.aborted) listener();
    });
    promise.catch(() => {});
    return { promise, clear: () => abortSignal.removeEventListener('abort', listener) };
  };
  const read = async (url, kind, request = {}, { allowRedirect = false } = {}) => {
    signal.throwIfAborted();
    const method = request.method || 'GET';
    need(!stopped && allowed.has(`${method} ${kind} ${url}`) && receipts.length < maxRequests, 'stopped source, unqualified request or request bound');
    const paced = interrupted(signal);
    try {
      for (;;) {
        signal.throwIfAborted();
        const remaining = 1101 - (monotonic() - last);
        if (remaining <= 0) break;
        await Promise.race([sleep(Math.ceil(remaining), signal), paced.promise]);
      }
    } finally { paced.clear(); }
    signal.throwIfAborted();
    const local = new AbortController(), combined = AbortSignal.any([signal, local.signal]);
    const clock = setTimeout(() => local.abort(timeout('Mondelez request deadline', requestMs)), requestMs);
    const abort = interrupted(combined);
    const receipt = { requestedUrl: url, method, kind, requestBody: request.body ?? null, requestHeaders: request.headers ?? null,
      status: null, responseUrl: null, redirected: null, headers: null, bodyComplete: false, bodyBytes: 0, bodySHA256: null, rawText: null };
    const chunks = [];
    let response, reader;
    try {
      combined.throwIfAborted();
      receipts.push(receipt); last = monotonic(); receipt.dispatchMonotonic = last;
      const pending = Promise.resolve(fetchImpl(url, { ...request, method, redirect: 'manual', credentials: 'omit', signal: combined,
        headers: { Accept: accepts[kind], 'User-Agent': 'Mozilla/5.0 (compatible; JobverifyCareerScraper/1.0)', ...(request.headers || {}) } }));
      pending.then(late => { if (combined.aborted) cancel(late?.body); }, () => {});
      response = await Promise.race([pending, abort.promise]);
      combined.throwIfAborted();
      Object.assign(receipt, { status: response.status, responseUrl: response.url, redirected: response.redirected,
        headers: Object.fromEntries(response.headers) });
      need(response.url === url && response.redirected === false, 'observed response identity changed');
      if (response.status === 301 && allowRedirect) return receipt;
      if (response.status !== 200) throw Object.assign(new Error(`Mondelez native HTTP ${response.status}`), { status: response.status, httpStatus: response.status });
      need(mimeFor[kind]?.test(response.headers.get('content-type') || ''), 'native response MIME changed');
      need(response.headers.get('cf-mitigated')?.toLowerCase() !== 'challenge'
        && response.headers.get('x-amzn-waf-action')?.toLowerCase() !== 'challenge', 'native access challenge');
      const length = response.headers.get('content-length'), encoding = response.headers.get('content-encoding')?.toLowerCase();
      need(length === null || /^\d+$/.test(length) && Number(length) <= bodyLimit, 'advertised native response bound');
      need(!encoding || ['identity', 'gzip', 'br', 'deflate'].includes(encoding), 'unqualified native response encoding');
      reader = response.body?.getReader(); need(reader, 'native response stream unavailable');
      for (;;) {
        combined.throwIfAborted();
        const part = await Promise.race([reader.read(), abort.promise]);
        combined.throwIfAborted();
        if (part.done) break;
        const bytes = Buffer.from(part.value), retained = bytes.subarray(0, Math.max(0, Math.min(bodyLimit - receipt.bodyBytes, totalLimit - total)));
        if (retained.length) { chunks.push(retained); receipt.bodyBytes += retained.length; total += retained.length; }
        need(retained.length === bytes.length, 'native response body or aggregate byte bound');
      }
      need(length === null || encoding && encoding !== 'identity' || Number(length) === receipt.bodyBytes, 'native response content length mismatch');
      const bytes = Buffer.concat(chunks);
      receipt.bodySHA256 = hash(bytes);
      receipt.rawText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      receipt.bodyComplete = true;
      need(!/<title[^>]*>\s*(?:Just a moment|Access Denied|Forbidden|Robot Check|Verify you are human)|id=["']challenge-form|_Incapsula_Resource/i.test(receipt.rawText), 'native access page');
      return receipt;
    } catch (error) {
      stopped = true;
      if (options.signal?.aborted) throw options.signal.reason;
      if (error && typeof error === 'object' && Object.isExtensible(error)) Object.assign(error, {
        requestedUrl: url, responseUrl: receipt.responseUrl, httpStatus: receipt.status, lifecycleCleanupAllowed: false, abortRetries: true,
      });
      throw error;
    } finally {
      clearTimeout(clock); abort.clear();
      cancel(reader || response?.body);
      if (reader) { try { reader.releaseLock?.(); } catch { /* The terminal audit retains any interrupted prefix. */ } }
      if (!receipt.bodyComplete && chunks.length) {
        const bytes = Buffer.concat(chunks); receipt.retainedPrefixBase64 = bytes.toString('base64'); receipt.bodySHA256 = hash(bytes);
      }
    }
  };
  return { read, signal,
    allow: (url, kind, method) => {
      const parsed = new URL(url);
      need(parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.hash && ['GET', 'POST'].includes(method)
        && Object.hasOwn(mimeFor, kind), 'invalid declared public request'); allowed.add(`${method} ${kind} ${url}`);
    },
    close: () => { clearTimeout(budget); controller.abort(); },
  };
}
