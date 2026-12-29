import assert from 'node:assert/strict'
import test from 'node:test'

import { run } from './script.js'

test('Metayb preserves terminal HTTP metadata without reading the body or retaining unrelated headers', async () => {
  const calls = []
  let bodyReads = 0
  let cancellations = 0
  await assert.rejects(run({ requestIntervalMs: 0, fetchImpl: async (url, init) => {
    calls.push([url, init.method, init.redirect, init.credentials])
    return { url, status: 429, headers: new Headers({ 'content-type': 'text/html', 'retry-after': '120', 'set-cookie': 'test=opaque' }),
      body: { getReader: () => { bodyReads++; throw Error('Unexpected terminal body access') }, cancel: async () => { cancellations++ } } }
  } }), error => {
    assert.equal(error.status, 429)
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.abortRetries, true)
    assert.equal(error.lifecycleCleanupAllowed, false)
    assert.deepEqual(error.sourceAudit.publicRequestReceipts[0].headers, { 'content-type': 'text/html', 'retry-after': '120' })
    return true
  })
  assert.deepEqual(calls, [['https://metayb.ai/', 'GET', 'manual', 'omit']])
  assert.equal(bodyReads, 0)
  assert.equal(cancellations, 1)
})

test('Metayb keeps an unknown first-party publisher build on hold before any ATS request', async () => {
  const calls = []
  await assert.rejects(run({ requestIntervalMs: 0, fetchImpl: async url => {
    calls.push(url)
    const response = new Response('<html><head><title>Metayb</title></head><body><div id="root"></div></body></html>', {
      status: 200, headers: { 'content-type': 'text/html' },
    })
    return Object.defineProperty(response, 'url', { value: url })
  } }), /reviewed whole current publisher\/client\/account context changed/)
  assert.deepEqual(calls, ['https://metayb.ai/'])
})
