import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { CAREERS } from './nativeModels.js'

const provider = getScraperCatalog().find(row => row.source === 'mistralsolutions')

for (const [status, challenge] of [[403, false], [200, true]]) {
  test(`Mistral preserves the original HTTP ${status} access stop`, async () => {
    const calls = []
    let canceled = false
    const fetchImpl = async (url, init) => {
      calls.push(url)
      assert.equal(init.credentials, 'omit')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.method, 'GET')
      return { status, url, headers: new Headers({ 'content-type': 'text/html', ...(challenge ? { 'cf-mitigated': 'challenge' } : {}) }),
        body: { getReader() { assert.fail('Access response body opened') }, cancel() { canceled = true } } }
    }
    await assert.rejects(createCatalogScraper(provider).run({ fetchImpl }), error => {
      assert.equal(error.httpStatus, status)
      assert.equal(error.requestedUrl, CAREERS)
      assert.equal(error.failureKind, 'blocked_or_access_denied')
      assert.equal(error.abortRetries, true)
      assert.equal(error.lifecycleCleanupAllowed, false)
      assert.equal(error.sourceScopeComplete, false)
      if (challenge) assert.equal(error.accessChallenge, true)
      return true
    })
    assert.deepEqual(calls, [CAREERS])
    assert.equal(canceled, true)
  })
}
