import assert from 'node:assert/strict'
import test from 'node:test'

import { INDIA_SEARCH_URL, SOURCE, run } from './script.js'

test('Ellucian preserves an exact publisher timeout without creating inventory evidence', async () => {
  const attempts = []
  const connectionError = Object.assign(Error('Connection timed out'), { code: 'UND_ERR_CONNECT_TIMEOUT' })
  const failure = new TypeError('fetch failed', { cause: connectionError })
  await assert.rejects(run({ fetchImpl: async (url, options) => {
    attempts.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    throw failure
  } }), error => {
    assert.equal(error.failureKind, 'network_or_timeout')
    assert.equal(error.cause, failure)
    assert.equal(error.abortRetries, false)
    assert.equal(error.requestedUrl, INDIA_SEARCH_URL)
    assert.equal(error.sourceAudit.source, SOURCE)
    assert.deepEqual(error.sourceAudit.publicRequestReceipts, [])
    assert.deepEqual(error.sourceAudit.transportFailure, { requestedUrl: INDIA_SEARCH_URL, code: 'UND_ERR_CONNECT_TIMEOUT' })
    assert.equal(error.sourceAudit.sourceScopeComplete, false)
    assert.equal(error.sourceAudit.lifecycleCleanupAllowed, false)
    return true
  })
  assert.deepEqual(attempts, [INDIA_SEARCH_URL])
})

test('Ellucian preserves the caller abort reason before opening a public request', async () => {
  const controller = new AbortController()
  const reason = new Error('Caller stopped the run')
  controller.abort(reason)
  await assert.rejects(run({ signal: controller.signal, fetchImpl: async () => assert.fail('Unexpected public read') }),
    error => error === reason)
})
