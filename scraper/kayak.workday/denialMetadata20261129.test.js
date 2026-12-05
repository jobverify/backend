import assert from 'node:assert/strict'
import test from 'node:test'
import { createCurrentReader } from './currentRead20261120.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

const home = 'https://www.kayak.co.in/'
function originalResponse({ status = 200, headers = {}, url = home } = {}) {
  const entity = new TextEncoder().encode('<html><title>Public carrier</title></html>')
  const observed = { readers: 0, cancels: 0 }
  const response = {
    status, url, redirected: false,
    headers: new Headers({ 'content-type': 'text/html;charset=utf-8', ...headers }),
    body: {
      cancel() { observed.cancels++; return Promise.resolve() },
      getReader() {
        observed.readers++
        let sent = false
        return {
          async read() { if (sent) return { done: true }; sent = true; return { done: false, value: entity } },
          async cancel() { observed.cancels++ },
          releaseLock() {},
        }
      },
    },
  }
  return { response, observed }
}

for (const [label, status, headers] of [
  ['Cloudflare HTTP 200', 200, { 'cf-mitigated': 'challenge' }],
  ['AWS HTTP 200', 200, { 'x-amzn-waf-action': 'challenge' }],
  ['HTTP 403', 403, {}],
  ['HTTP 429', 429, { 'retry-after': '30' }],
]) test(`KAYAK preserves ${label} denial metadata before native body parsing`, async () => {
  const { response, observed } = originalResponse({ status, headers })
  let requests = 0
  const io = createCurrentReader({ requestIntervalMs: 0, fetchImpl: async (url, init) => {
    requests++
    assert.equal(url, home)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    return response
  } }, url => url === home)
  try {
    await assert.rejects(io.read(home), error => {
      assert.equal(error.status, status)
      assert.equal(error.httpStatus, status)
      assert.equal(error.abortRetries, true)
      assert.equal(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
      assert.equal(classifyScraperError(error).softFailure, true)
      return true
    })
    assert.equal(requests, 1)
    assert.equal(observed.readers, 0)
    assert.equal(observed.cancels, 1)
  } finally { io.close() }
})

test('KAYAK retains ordinary HTTP 200 content and benign CDN metadata', async () => {
  const { response, observed } = originalResponse({ headers: { 'cf-ray': 'public-opaque-observation' } })
  const io = createCurrentReader({ requestIntervalMs: 0, fetchImpl: async () => response }, url => url === home)
  try {
    const page = await io.read(home)
    assert.match(page.text, /Public carrier/)
    assert.equal(page.status, 200)
    assert.equal(observed.readers, 1)
    assert.equal(io.stats().requests, 1)
  } finally { io.close() }
})

test('KAYAK retains a foreign original response URL as an identity failure even with denial headers', async () => {
  const { response, observed } = originalResponse({ url: 'https://foreign.example/', headers: { 'cf-mitigated': 'challenge' } })
  const io = createCurrentReader({ requestIntervalMs: 0, fetchImpl: async () => response }, url => url === home)
  try {
    await assert.rejects(io.read(home), error => {
      assert.notEqual(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
      assert.match(error.message, /identity|redirect/)
      return true
    })
    assert.equal(observed.readers, 0)
    assert.equal(observed.cancels, 1)
  } finally { io.close() }
})

test('KAYAK cancels a late unread response after preserving an opaque caller abort', async () => {
  const caller = new AbortController(), reason = Object.freeze({ source: 'kayak-caller-abort' })
  const { response, observed } = originalResponse()
  let completeFetch
  const io = createCurrentReader({ signal: caller.signal, requestIntervalMs: 0, fetchImpl: () => new Promise(resolve => { completeFetch = resolve }) }, url => url === home)
  try {
    const pending = io.read(home)
    await new Promise(resolve => setImmediate(resolve))
    caller.abort(reason)
    await assert.rejects(pending, error => error === reason)
    completeFetch(response)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(observed.readers, 0)
    assert.equal(observed.cancels, 1)
  } finally { io.close() }
})
