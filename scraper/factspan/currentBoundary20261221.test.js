import assert from 'node:assert/strict'
import test from 'node:test'
import { run } from './script.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'

// Controlled transport boundaries only. No response here is a captured native
// page or a claim that the archived renderer/identity failure is recovered.
const SOURCE = 'factspan', ENTRY = 'https://www.factspan.com/current-opening-jobs/', PREFIX = 'Factspan current native inventory:'
const html = '<!doctype html><html><head><title>Controlled unavailable publisher</title></head><body>Boundary control</body></html>'
const response = (status = 200) => Object.defineProperty(new Response(html, {
  status, headers: { 'content-type': 'text/html; charset=utf-8' },
}), 'url', { value: ENTRY })
const rejected = promise => promise.then(() => assert.fail('Expected rejection'), error => error)
const withFetch = async (fetchImpl, callback) => {
  const original = globalThis.fetch
  globalThis.fetch = fetchImpl
  try { return await callback() } finally { globalThis.fetch = original }
}

test(SOURCE + ' actual default makes one attempt for a terminal native contract failure', async () => {
  let reads = 0
  const failure = await withFetch(async (url, options) => {
    reads++
    assert.equal(url, ENTRY)
    assert.equal(options.method, 'GET')
    assert.ok(options.signal instanceof AbortSignal)
    return response()
  }, () => rejected(withRetry(() => run({ sourceTimeoutMs: 1000 }), {
    attempts: 4, baseDelayMs: 0, label: SOURCE + '-controlled-contract',
  })))
  assert.equal(reads, 1, 'A deterministic contract error must not reacquire the complete source')
  assert.equal(getRetryMetadata(failure).attemptsUsed, 1)
  assert.equal(failure.abortRetries, true)
  assert.equal(failure.failureKind, 'parser_or_contract_error')
  assert.equal(failure.sourceScopeComplete, false)
  assert.equal(failure.lifecycleCleanupAllowed, false)
  assert.ok(failure.cause.message.startsWith(PREFIX))
})

const reasons = [
  ['frozen opaque object', () => Object.freeze({ owner: SOURCE })],
  ['null', () => null],
  ['primitive string', () => 'caller-' + SOURCE],
  ['caller Error with source-like text', () => new Error(PREFIX + ' caller-owned cancellation')],
  ['frozen caller TimeoutError', () => Object.freeze(new DOMException('Caller deadline', 'TimeoutError'))],
]
for (const [label, makeReason] of reasons) test(SOURCE + ' actual default preserves ' + label + ' after fetch rejects', async () => {
  const controller = new AbortController(), reason = makeReason()
  const descriptors = reason !== null && typeof reason === 'object' ? Object.getOwnPropertyDescriptors(reason) : null
  let reads = 0
  const failure = await withFetch(async (_url, options) => {
    reads++
    controller.abort(reason)
    assert.equal(options.signal.aborted, true)
    // A transport can reject with its own AbortError. Caller ownership wins.
    throw new DOMException('Transport cancellation envelope', 'AbortError')
  }, () => rejected(run({ signal: controller.signal, sourceTimeoutMs: 1000 })))
  assert.equal(reads, 1)
  assert.equal(failure, reason)
  if (descriptors) assert.deepEqual(Object.getOwnPropertyDescriptors(reason), descriptors)
})

test(SOURCE + ' real retry boundary retains caller reason and does not reacquire', async () => {
  const controller = new AbortController(), reason = Object.freeze({ owner: SOURCE + '-retry' })
  let reads = 0
  const failure = await withFetch(async () => {
    reads++
    controller.abort(reason)
    throw new DOMException('Transport cancellation envelope', 'AbortError')
  }, () => rejected(withRetry(() => run({ signal: controller.signal, sourceTimeoutMs: 1000 }), {
    signal: controller.signal, attempts: 4, baseDelayMs: 0, label: SOURCE + '-controlled-caller',
  })))
  assert.equal(reads, 1)
  assert.equal(failure, reason)
  assert.deepEqual(Reflect.ownKeys(reason), ['owner'])
})

test(SOURCE + ' observed HTTP denial remains an HTTP error and stops retries', async () => {
  let reads = 0
  const failure = await withFetch(async () => { reads++; return response(403) },
    () => rejected(withRetry(() => run({ sourceTimeoutMs: 1000 }), {
      attempts: 4, baseDelayMs: 0, label: SOURCE + '-controlled-denial',
    })))
  assert.equal(reads, 1)
  assert.equal(getRetryMetadata(failure).attemptsUsed, 1)
  assert.equal(failure.cause.status, 403)
  assert.equal(failure.cause.httpStatus, 403)
  assert.notEqual(failure.failureKind, 'parser_or_contract_error')
})

test(SOURCE + ' controlled HTTP 503 keeps its existing non-parser retry policy', async () => {
  let reads = 0
  const failure = await withFetch(async () => { reads++; return response(503) },
    () => rejected(withRetry(() => run({ sourceTimeoutMs: 1000 }), {
      attempts: 2, baseDelayMs: 0, label: SOURCE + '-controlled-503',
    })))
  assert.equal(reads, 2)
  assert.equal(getRetryMetadata(failure).attemptsUsed, 2)
  assert.equal(failure.cause.httpStatus, 503)
  assert.notEqual(failure.failureKind, 'parser_or_contract_error')
})

test(SOURCE + ' unrelated transport error is not mutated into a parser error', async () => {
  const original = Object.freeze(Object.assign(new Error('Controlled transport failure'), { code: 'ECONNRESET' }))
  const failure = await withFetch(async () => { throw original },
    () => rejected(run({ sourceTimeoutMs: 1000 })))
  assert.equal(failure, original)
  assert.equal(failure.abortRetries, undefined)
  assert.equal(failure.failureKind, undefined)
})

test(SOURCE + ' already-aborted caller prevents the first default request', async () => {
  const controller = new AbortController(), reason = Object.freeze({ owner: SOURCE + '-pre-aborted' })
  controller.abort(reason)
  let reads = 0
  const failure = await withFetch(async () => { reads++; assert.fail('No dispatch is permitted') },
    () => rejected(run({ signal: controller.signal, sourceTimeoutMs: 1000 })))
  assert.equal(reads, 0)
  assert.equal(failure, reason)
})

