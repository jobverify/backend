import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { run, CAREERS_URL } from './script.js'

test('Firmenich retains timely HTTP403 when later response metadata throws', async () => {
  let reads = 0, pulls = 0, cancels = 0
  const metadataError = new Error('Native URL metadata unavailable')
  const fetchImpl = async () => {
    reads++
    return Object.defineProperty(new Response(new ReadableStream({ pull() { pulls++ }, cancel() { cancels++ } }, { highWaterMark: 0 }), { status: 403, headers: { 'content-type': 'text/html' } }), 'url', { get() { throw metadataError } })
  }
  await assert.rejects(run({ fetchImpl, requestIntervalMs: 0 }), error => {
    assert.equal(error.status ?? error.httpStatus, 403); assert.equal(error.nativeCollectionEvidence.transport.receipts[0].status, 403)
    assert.equal(error.failureKind, 'blocked_or_access_denied'); assert.equal(error.abortRetries, true); assert.equal(error.cause, metadataError); return true
  })
  assert.equal(reads, 1); assert.equal(pulls, 0); assert.equal(cancels, 1)
})
test('Firmenich preserves a successful-response metadata error without inventing an HTTP denial', async () => {
  let reads = 0
  const metadataError = new Error('Successful response URL metadata unavailable')
  await assert.rejects(run({ fetchImpl: async () => { reads++; return Object.defineProperty(new Response('', { status: 200 }), 'url', { get() { throw metadataError } }) }, requestIntervalMs: 0 }), error => error === metadataError)
  assert.equal(reads, 1)
})
test('Firmenich keeps known foreign response identity hard when its headers subsequently throw', async () => {
  const metadataError = new Error('Native headers unavailable')
  const fetchImpl = async () => Object.defineProperties(new Response('', { status: 403 }), { url: { value: 'https://other.invalid/' }, headers: { get() { throw metadataError } } })
  await assert.rejects(run({ fetchImpl, requestIntervalMs: 0 }), error => {
    assert.equal(error.status, 403); assert.equal(error.responseUrl, 'https://other.invalid/'); assert.equal(error.softFailure, false)
    assert.equal(error.failureKind, 'parser_or_contract_error'); assert.equal(error.cause, metadataError); return true
  })
})
test('Firmenich genuinely late HTTP403 remains a request timeout', async () => {
  const fetchImpl = async () => { const until = performance.now() + 30; while (performance.now() < until) { /* Model a synchronous transport overrun. */ } return Object.defineProperty(new Response('', { status: 403 }), 'url', { value: CAREERS_URL }) }
  await assert.rejects(run({ fetchImpl, requestIntervalMs: 0, requestTimeoutMs: 10 }), error => { assert.equal(error.name, 'TimeoutError'); assert.equal(error.status, undefined); return true })
})
test('Firmenich observes original opaque abort during response metadata access', async () => {
  for (const reason of [Object.freeze({ firmenich: 'metadata-abort' }), null, 0]) {
    const caller = new AbortController(); let reads = 0, rejected = false
    const fetchImpl = async () => { reads++; return Object.defineProperty(new Response('', { status: 403 }), 'url', { get() { caller.abort(reason); throw Error('secondary metadata') } }) }
    try { await run({ fetchImpl, requestIntervalMs: 0, signal: caller.signal }) } catch (error) { rejected = true; assert.equal(error, reason) }
    assert.equal(rejected, true); assert.equal(reads, 1)
  }
})
test('Firmenich source deadline begins before option getters', async () => {
  let reads = 0
  await assert.rejects(run({ sourceTimeoutMs: 1, get fetchImpl() { const until = performance.now() + 10; while (performance.now() < until) { /* Model a synchronous option-access overrun. */ } return () => { reads++ } } }), error => error?.name === 'TimeoutError')
  assert.equal(reads, 0)
})
test('Firmenich explicit historical page diagnostics retain old bounded behavior', async () => {
  const packet = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-configured-careers-20261220.json.gz', import.meta.url)))), reads = []
  const fetchPage = async url => { reads.push(url); assert.equal(url, CAREERS_URL); return { url, status: 200, html: Buffer.from(packet.bodyBase64, 'base64').toString('utf8') } }
  await assert.rejects(run({ fetchPage, maxRequests: 1, maxPages: 1, maxDetails: 1, sourceTimeoutMs: 1000, now: () => '2026-12-20T03:00:00.000Z' }), /Current verified recruitment inventory is unavailable/)
  assert.deepEqual(reads, [CAREERS_URL])
})
