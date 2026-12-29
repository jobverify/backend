import test from 'node:test'
import assert from 'node:assert/strict'
const api = await import('./currentEmbeddedRead20261220.js').catch(error => error.code === 'ERR_MODULE_NOT_FOUND' ? {} : Promise.reject(error))
const INDEX = 'https://webandcrafts.com/careers/job-openings'
const ROLE = INDEX + '/business-development-manager'
const result = (url, {status = 200, body = '<html><title>Native careers</title></html>', headers = {'content-type': 'text/html'}} = {}) => Object.defineProperties(new Response(body, {status, headers}), {url: {value: url}, redirected: {value: false}})
const create = options => {
  assert.equal(typeof api.createEmbeddedReader, 'function', 'bounded current native reader required')
  return api.createEmbeddedReader(options)
}

test('source default rejects a sub-1100ms live request interval before dispatch', () => {
  assert.throws(() => create({requestIntervalMs: 1000}), /1100|pacing|interval/i)
})

test('remaining-time loop preserves physical spacing when waits repeatedly wake early', async () => {
  let clock = 0
  const calls = [], waits = []
  const io = create({requestIntervalMs: 1100, monotonicNow: () => clock, wait: async milliseconds => { waits.push(milliseconds); clock += Math.max(1, Math.floor(milliseconds / 2)) }, fetchImpl: async url => { calls.push(clock); return result(url) }})
  try {
    await io.read(INDEX); await io.read(INDEX)
    assert.equal(calls.length, 2)
    assert.ok(calls[1] - calls[0] >= 1100)
    assert.ok(waits.length > 1)
  } finally { io.close() }
})

test('caller abort during pacing preserves its exact reason and prevents dispatch', async () => {
  let clock = 0, calls = 0
  const controller = new AbortController(), reason = Object.freeze({caller: 'stop-current-native-read'})
  const io = create({signal: controller.signal, requestIntervalMs: 1100, monotonicNow: () => clock, wait: async () => { clock++; controller.abort(reason) }, fetchImpl: async url => { calls++; return result(url) }})
  try {
    await io.read(INDEX)
    await assert.rejects(io.read(INDEX), error => error === reason)
    assert.equal(calls, 1)
  } finally { io.close() }
})

test('access denial is checked before reader acquisition and cancellation cannot stall it', async () => {
  let readers = 0, cancels = 0, calls = 0
  let requestSignal
  const io = create({requestIntervalMs: 0, fetchImpl: async (url, init) => { calls++; requestSignal = init.signal; return {status: 403, url, redirected: false, headers: new Headers({'content-type': 'text/html'}), body: {getReader() { readers++; throw Error('must not acquire rejected body') }, cancel() { cancels++; return new Promise(() => {}) }}} }})
  try {
    await assert.rejects(io.read(INDEX), /403|denied/i)
    await assert.rejects(io.read(INDEX))
    assert.equal(readers, 0); assert.equal(cancels, 1); assert.equal(calls, 1)
    assert.equal(requestSignal.aborted, true)
  } finally { io.close() }
})

test('an unexpected MIME type is rejected before the body reader', async () => {
  let readers = 0
  const io = create({requestIntervalMs: 0, fetchImpl: async url => ({status: 200, url, redirected: false, headers: new Headers({'content-type': 'application/json'}), body: {getReader() { readers++; throw Error('unread rejected body') }, cancel() { return Promise.resolve() }}})})
  try { await assert.rejects(io.read(INDEX), /MIME/i); assert.equal(readers, 0) } finally { io.close() }
})

test('a stalled body and stalled cancel remain bounded and cannot trigger another request', async () => {
  let calls = 0, cancels = 0
  const io = create({requestIntervalMs: 0, requestTimeoutMs: 25, fetchImpl: async url => { calls++; return {status: 200, url, redirected: false, headers: new Headers({'content-type': 'text/html'}), body: {getReader: () => ({read: () => new Promise(() => {}), cancel: () => { cancels++; return new Promise(() => {}) }, releaseLock() {}})}} }})
  try {
    await assert.rejects(io.read(INDEX), /deadline|timeout/i)
    await assert.rejects(io.read(INDEX))
    assert.equal(calls, 1); assert.equal(cancels, 1)
  } finally { io.close() }
})

test('only exact same-role literal HTTP and HTTPS redirect locations are followed', async () => {
  const http = ROLE.replace('https:', 'http:') + '?job_id=60&dept=10', https = ROLE + '?job_id=60&dept=10'
  const calls = []
  const io = create({requestIntervalMs: 0, fetchImpl: async (url, init) => {
    calls.push(url); assert.equal(init.credentials, 'omit'); assert.equal(init.redirect, 'manual'); assert.equal(init.method, 'GET')
    if (url === ROLE) return result(url, {status: 301, body: null, headers: {location: http}})
    if (url === http) return result(url, {status: 301, body: null, headers: {location: https}})
    assert.equal(url, https); return result(url)
  }})
  try {
    io.allowRole(ROLE)
    const packet = await io.read(ROLE)
    assert.equal(packet.url, https)
    assert.deepEqual(calls, [ROLE, http, https])
    assert.equal(io.receipts.length, 3)
    assert.equal(io.receipts[0].bodyNotRead, true)
    assert.equal(io.receipts[2].bodyComplete, true)
  } finally { io.close() }
})

test('foreign role redirect is terminal and cannot be followed or retried', async () => {
  let calls = 0
  const io = create({requestIntervalMs: 0, fetchImpl: async url => { calls++; return result(url, {status: 302, body: null, headers: {location: 'https://foreign.invalid/private'}}) }})
  try {
    io.allowRole(ROLE)
    await assert.rejects(io.read(ROLE), /redirect|authority/i)
    await assert.rejects(io.read(INDEX))
    assert.equal(calls, 1)
  } finally { io.close() }
})

test('same-role redirect loops are terminal without repeated physical requests', async () => {
  let calls = 0
  const io = create({requestIntervalMs: 0, fetchImpl: async url => { calls++; return result(url, {status: 301, body: null, headers: {location: ROLE}}) }})
  try { io.allowRole(ROLE); await assert.rejects(io.read(ROLE), /loop/i); assert.equal(calls, 1) } finally { io.close() }
})

test('an unbound guessed URL never reaches the transport', async () => {
  let calls = 0
  const io = create({requestIntervalMs: 0, fetchImpl: async url => { calls++; return result(url) }})
  try { await assert.rejects(io.read(INDEX + '/guessed-role'), /bound|declared|allowed/i); assert.equal(calls, 0) } finally { io.close() }
})

test('a complete challenge HTML response stops subsequent native requests', async () => {
  let calls = 0
  const io = create({requestIntervalMs: 0, fetchImpl: async url => { calls++; return result(url, {body: '<html><head><title>Just a moment...</title></head><body>Checking your browser</body></html>'}) }})
  try { await assert.rejects(io.read(INDEX), /challenge/i); await assert.rejects(io.read(INDEX)); assert.equal(calls, 1) } finally { io.close() }
})

test('native denial error retains HTTP status aliases and exact request and response URLs', async () => {
  let calls = 0
  const io = create({requestIntervalMs: 0, fetchImpl: async url => { calls++; return result(url, {status: 403}) }})
  try {
    await assert.rejects(io.read(INDEX), error => {
      assert.equal(error.failureKind, 'blocked_or_access_denied')
      assert.equal(error.status, 403)
      assert.equal(error.httpStatus, 403)
      assert.equal(error.requestedUrl, INDEX)
      assert.equal(error.responseUrl, INDEX)
      assert.equal(error.abortRetries, true)
      return true
    })
    assert.equal(calls, 1)
  } finally { io.close() }
})
