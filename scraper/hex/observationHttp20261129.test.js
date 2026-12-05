import assert from 'node:assert/strict'
import test from 'node:test'
import { runCurrentHex } from './currentPublished20261120.js'
import { currentReader } from './currentRead20261120.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence, SOURCE_OBSERVATION_EVIDENCE } from '../../scraper-support/utils/sourceObservationEvidence.js'

const home = 'https://hex.tech/careers/'
const originalResponse = (body, status, headers) => Object.defineProperty(new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } }), 'url', { value: home })

for (const key of ['maxJobs', 'maxPages']) test(`HEX ${key} zero retains unknown observations without an acquired document`, async () => {
  let requests = 0
  const jobs = await runCurrentHex({ [key]: 0, requestIntervalMs: 0, fetchImpl: async () => {
    requests++
    throw Error('No public document may be acquired for a zero cap')
  } })
  assert.equal(requests, 0)
  assert.equal(jobs.length, 0)
  assert.equal(readSourceObservationEvidence(jobs, 'hex'), null)
  assert.equal(Object.hasOwn(jobs, SOURCE_OBSERVATION_EVIDENCE), false)
  assert.equal(jobs.nativeCollectionEvidence.configuredOwnCurrentIndiaJobs, null)
  assert.equal(jobs.nativeCollectionEvidence.originalResponses.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

for (const [label, status, headers] of [
  ['HTTP200 Cloudflare', 200, { 'cf-mitigated': 'challenge' }],
  ['HTTP200 AWS', 200, { 'x-amzn-waf-action': 'challenge' }],
  ['HTTP503 Cloudflare', 503, { 'cf-mitigated': 'challenge' }],
  ['ordinary HTTP403', 403, {}],
]) test(`HEX preserves ${label} original denial metadata with retries stopped`, async () => {
  let requests = 0
  await assert.rejects(runCurrentHex({ requestIntervalMs: 0, fetchImpl: async (url, init) => {
    requests++
    assert.equal(url, home)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    return originalResponse('<html><title>Public access check</title></html>', status, headers)
  } }), error => {
    assert.equal(error.status, status)
    assert.equal(error.abortRetries, true)
    assert.equal(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
    assert.equal(classifyScraperError(error).softFailure, true)
    return true
  })
  assert.equal(requests, 1)
})

test('HEX retains explicit denial metadata when its entity is not valid UTF8', async () => {
  const io = currentReader([home], ['https://hex.tech'], { requestIntervalMs: 0, fetchImpl: async () => originalResponse(Uint8Array.of(0xc3, 0x28), 200, { 'cf-mitigated': 'challenge' }) })
  try {
    await assert.rejects(io.read(home), error => error.status === 200 && error.accessChallenge === true && error.failureKind === 'blocked_or_access_denied')
    assert.equal(io.receipts[0].bodyComplete, true)
    assert.equal(io.receipts[0].bodyBase64, Buffer.from([0xc3, 0x28]).toString('base64'))
  } finally { io.close() }
})

test('HEX retains an observed denial when original body acquisition fails', async () => {
  const body = new ReadableStream({ start(controller) { controller.error(Error('original entity read failed')) } })
  const io = currentReader([home], ['https://hex.tech'], { requestIntervalMs: 0, fetchImpl: async () => originalResponse(body, 200, { 'x-amzn-waf-action': 'challenge' }) })
  try { await assert.rejects(io.read(home), error => error.status === 200 && error.accessChallenge === true && error.failureKind === 'blocked_or_access_denied') } finally { io.close() }
})

test('HEX retains an ordinary HTTP503 upstream response without a false challenge classification', async () => {
  const io = currentReader([home], ['https://hex.tech'], { requestIntervalMs: 0, fetchImpl: async () => originalResponse('Maintenance', 503, {}) })
  try {
    await assert.rejects(io.read(home), error => {
      assert.equal(error.status, 503)
      assert.equal(error.nativeUnavailable, true)
      assert.notEqual(error.accessChallenge, true)
      assert.notEqual(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
      return true
    })
  } finally { io.close() }
})

test('HEX preserves an admitted manual navigation response while a challenge cannot become navigation proof', async () => {
  for (const challenged of [false, true]) {
    const io = currentReader([home], ['https://hex.tech'], { requestIntervalMs: 0, fetchImpl: async () => originalResponse('Moved', 301, { location: '/careers', ...(challenged ? { 'cf-mitigated': 'challenge' } : {}) }) })
    try {
      if (challenged) await assert.rejects(io.read(home, { navigation: true }), error => error.status === 301 && error.accessChallenge === true && error.failureKind === 'blocked_or_access_denied')
      else {
        const page = await io.read(home, { navigation: true })
        assert.equal(page.status, 301)
        assert.equal(page.headers.location, '/careers')
        assert.equal(page.bodyComplete, true)
      }
    } finally { io.close() }
  }
})

test('HEX exact opaque caller cancellation overrides observed denial and entity failure', async () => {
  const caller = new AbortController()
  let canceled = 0
  const response = { status: 200, url: home, redirected: false, headers: new Headers({ 'content-type': 'text/html', 'x-amzn-waf-action': 'challenge' }), body: {
    getReader() { return { async read() { caller.abort(null); throw Error('Original entity failed after caller abort') }, async cancel() { canceled++ }, releaseLock() {} } },
  } }
  const io = currentReader([home], ['https://hex.tech'], { signal: caller.signal, requestIntervalMs: 0, fetchImpl: async () => response })
  try {
    await assert.rejects(io.read(home), error => error === null)
    assert.equal(canceled, 1)
  } finally { io.close() }
})

test('HEX never inspects an opaque caller reason while preserving its exact identity', async () => {
  const caller = new AbortController()
  let inspected = 0
  const reason = Object.freeze(Object.defineProperty({}, 'message', { get() { inspected++; throw Error('An opaque reason must not be inspected') } }))
  const response = { status: 200, url: home, redirected: false, headers: new Headers({ 'content-type': 'text/html', 'cf-mitigated': 'challenge' }), body: {
    getReader() { return { async read() { caller.abort(reason); throw reason }, async cancel() {}, releaseLock() {} } },
  } }
  const io = currentReader([home], ['https://hex.tech'], { signal: caller.signal, requestIntervalMs: 0, fetchImpl: async () => response })
  try {
    await assert.rejects(io.read(home), error => error === reason)
    assert.equal(inspected, 0)
  } finally { io.close() }
})

function queueAfter(steps, operation) {
  if (steps === 0) operation()
  else queueMicrotask(() => queueAfter(steps - 1, operation))
}

function trackedResponse() {
  const state = { cancels: 0, readers: 0, releases: 0 }
  let read = false
  const reader = {
    async read() {
      if (read) return { done: true }
      read = true
      return { done: false, value: Buffer.from('<title>Hex native public page</title>') }
    },
    async cancel() { state.cancels++ },
    releaseLock() { state.releases++ },
  }
  return { state, response: {
    status: 200,
    url: home,
    redirected: false,
    headers: new Headers({ 'content-type': 'text/html' }),
    body: { getReader() { state.readers++; return reader }, cancel: reader.cancel },
  } }
}

for (const steps of [1, 2, 3, 4, 5, 6]) test(`HEX cancellation at response microtask boundary ${steps} disposes its single body once`, async () => {
  const caller = new AbortController()
  const reason = Object.freeze({ source: 'opaque caller cancellation' })
  const packet = trackedResponse()
  const io = currentReader([home], ['https://hex.tech'], { signal: caller.signal, requestIntervalMs: 0, fetchImpl: () => {
    queueAfter(steps, () => caller.abort(reason))
    return packet.response
  } })
  try {
    await assert.rejects(io.read(home), error => error === reason)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(packet.state.cancels, 1, JSON.stringify(packet.state))
    if (steps === 1) assert.equal(packet.state.readers, 0)
    assert.equal(packet.state.releases, packet.state.readers)
  } finally { io.close() }
})

test('HEX disposes a truly late unread response once after exact caller cancellation', async () => {
  const caller = new AbortController()
  const reason = Object.freeze({ source: 'cancel before original response' })
  const packet = trackedResponse()
  let resolveFetch
  let fetchStarted
  const started = new Promise(resolve => { fetchStarted = resolve })
  const io = currentReader([home], ['https://hex.tech'], { signal: caller.signal, requestIntervalMs: 0, fetchImpl: () => {
    fetchStarted()
    return new Promise(resolve => { resolveFetch = resolve })
  } })
  try {
    const reading = io.read(home)
    await started
    caller.abort(reason)
    await assert.rejects(reading, error => error === reason)
    assert.equal(packet.state.cancels, 0)
    resolveFetch(packet.response)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(packet.state.cancels, 1)
    assert.equal(packet.state.readers, 0)
    assert.equal(packet.state.releases, 0)
  } finally { io.close() }
})
