import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { run } from './script.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-program-prefix-20261222.json.gz', import.meta.url))))
const API = 'https://outrely.com/api/embed/contlo'
assert.equal(fixture.genuine, true); assert.equal(fixture.responses.length, 14)
for (const packet of fixture.responses) {
  const body = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(body.length, packet.bodyBytes)
  assert.equal(createHash('sha256').update(body).digest('hex'), packet.bodySHA256)
}

function replay(edit = (_packet, bytes) => bytes) {
  const calls = [], stop = Object.assign(Error('Explicit offline API boundary; no API response supplied'), { code: 'CONTLO_CURRENT_PROGRAM_BOUNDARY' })
  const options = { signal: new AbortController().signal,
    // This focused offline regression controls pacing only. The earlier actual
    // saved-prefix diagnostic preserved default pacing and remains separate.
    requestIntervalMs: 0,
    fetchImpl: async (url, init) => {
      assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
      assert.equal(init.body, undefined); assert.equal(init.cache, undefined); assert(init.signal instanceof AbortSignal)
      const index = calls.length; calls.push(url)
      if (index === fixture.responses.length) {
        assert.equal(url, API); assert.deepEqual(init.headers, { Accept: 'application/json' }); throw stop
      }
      const packet = fixture.responses[index]
      assert(packet, 'No requests beyond the exact retained prefix and API boundary')
      assert.equal(url, packet.url)
      const value = new Response(edit(packet, Buffer.from(packet.bodyBase64, 'base64')), {
        status: packet.status, statusText: packet.statusText, headers: packet.headers })
      Object.defineProperty(value, 'url', { value: packet.responseUrl })
      Object.defineProperty(value, 'redirected', { value: packet.redirected })
      return value
    } }
  return { calls, stop, options }
}

test('Genuine current canonical publisher and embed reach the exact existing public API boundary', async () => {
  const state = replay()
  await assert.rejects(run(state.options), error => error === state.stop)
  assert.deepEqual(state.calls, [...fixture.responses.map(row => row.url), API])
})

for (const [name, target, before, after] of [
  ['foreign owning component', 12, 'https://outrely.com/embed.js', 'https://example.invalid/embed.js'],
  ['changed method', 13, "xhr.open('GET'", "xhr.open('POST'"],
  ['new native field interpretation', 13, 'job.excerpt', 'job.qualifications'],
  ['extra request', 13, 'xhr.send();', 'xhr.send(); fetch("https://example.invalid/");'],
]) test('Unreviewed current program remains held: ' + name, async () => {
  let mutations = 0
  const state = replay((packet, bytes) => {
    if (packet.url !== fixture.responses[target].url) return bytes
    const source = bytes.toString('utf8'), changed = source.replace(before, after)
    assert.notEqual(changed, source); mutations++; return Buffer.from(changed)
  })
  await assert.rejects(run(state.options), error => error.failureKind === 'parser_or_contract_error'
    && /whole reviewed current corporate\/native embed program/.test(error.message))
  assert.equal(mutations, 1); assert.equal(state.calls.includes(API), false)
})
