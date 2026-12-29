import assert from 'node:assert/strict'
import test from 'node:test'

import { CAREERS_URL, run } from './script.js'

test('Vertex Global Services stops a public access challenge before reading any auxiliary page', async () => {
  const requests = []
  await assert.rejects(run({ fetchImpl: async (url, options) => {
    requests.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    return Object.defineProperty(new Response('Challenge', { status: 200, headers: { 'cf-mitigated': 'challenge' } }),
      'url', { value: url })
  } }), { failureKind: 'blocked_or_access_denied', abortRetries: true, status: 200, requestedUrl: CAREERS_URL })
  assert.deepEqual(requests, [CAREERS_URL])
})
