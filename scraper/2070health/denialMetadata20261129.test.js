import assert from 'node:assert/strict'
import test from 'node:test'
import { createHealth2070NativeScraper } from './native20261108.js'
import { nativeTransport } from './transport20261108.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

const home = 'https://2070health.com/careers/'
const originalResponse = (body, { status = 200, headers = {}, url = home } = {}) => {
  const response = new Response(body, { status, headers: { 'content-type': 'text/html;charset=utf-8', ...headers } })
  Object.defineProperty(response, 'url', { value: url })
  return response
}

for (const [label, status, headers] of [
  ['Cloudflare HTTP 200', 200, { 'cf-mitigated': 'challenge' }],
  ['AWS HTTP 200', 200, { 'x-amzn-waf-action': 'challenge' }],
  ['Cloudflare HTTP 503', 503, { 'cf-mitigated': 'challenge' }],
  ['AWS HTTP 202', 202, { 'x-amzn-waf-action': 'challenge' }],
  ['HTTP 403', 403, {}],
]) test(`2070Health preserves ${label} as a denial with its entire original entity`, async () => {
  const body = '<html><title>Public access check</title></html>'
  let reads = 0
  await assert.rejects(createHealth2070NativeScraper().run({ rateLimitMs: 0, fetchImpl: async (url, init) => {
    reads++
    assert.equal(url, home)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    return originalResponse(body, { status, headers })
  } }), error => {
    assert.equal(error.status, status)
    assert.equal(error.abortRetries, true)
    assert.equal(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
    assert.equal(classifyScraperError(error).softFailure, true)
    assert.equal(error.sourceScopeComplete, false)
    assert.equal(error.lifecycleCleanupAllowed, false)
    const retained = error.nativeEvidence.rawResponses[0].response
    assert.equal(retained.status, status)
    assert.equal(retained.url, home)
    assert.equal(retained.bodyComplete, true)
    assert.equal(retained.acquisitionValidated, true)
    assert.equal(retained.body, body)
    assert.equal(Buffer.from(retained.rawBodyBase64, 'base64').toString('utf8'), body)
    return true
  })
  assert.equal(reads, 1)
})

test('2070Health retains an ordinary HTTP 200 entity with benign CDN metadata', async () => {
  let retained
  const body = '<html><title>Published original</title></html>'
  const result = await nativeTransport({ timeoutMs: 1000, onReceipt: packet => { retained = packet }, fetchImpl: async () => originalResponse(body, { headers: { 'cf-ray': 'public-opaque-observation' } }) })(home)
  assert.equal(result, retained)
  assert.equal(result.status, 200)
  assert.equal(result.bodyComplete, true)
  assert.equal(result.acquisitionValidated, true)
  assert.equal(result.body, body)
})

test('2070Health keeps a foreign response identity failure distinct from explicit denial headers', async () => {
  await assert.rejects(nativeTransport({ timeoutMs: 1000, onReceipt() {}, fetchImpl: async () => originalResponse('<html>Other publisher</html>', { url: 'https://foreign.example/', headers: { 'cf-mitigated': 'challenge' } }) })(home), error => {
    assert.equal(error.code, 'HEALTH2070_RESPONSE_IDENTITY')
    assert.notEqual(error.failureKind, 'blocked_or_access_denied')
    return true
  })
})
