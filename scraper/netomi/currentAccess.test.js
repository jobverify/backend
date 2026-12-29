import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'

const boardURL = 'https://jobs.lever.co/netomi'
const provider = getScraperCatalog().find(row => row.source === 'netomi')
const scraper = createCatalogScraper(provider)

for (const header of ['cf-mitigated', 'x-amzn-waf-action']) {
  test(`Netomi stops on an HTTP 200 ${header} challenge before reading its body`, async () => {
    const calls = []
    const fetchImpl = async (url, options) => {
      calls.push(url)
      assert.equal(options.credentials, 'omit')
      assert.equal(options.redirect, 'manual')
      return { status: 200, url, redirected: false, headers: new Headers({ [header]: 'challenge', 'content-type': 'text/html' }),
        body: { getReader() { assert.fail('Access challenge body read') }, cancel() {} } }
    }
    await assert.rejects(scraper.run({ fetchImpl }), {
      httpStatus: 200, failureKind: 'blocked_or_access_denied', accessChallenge: true, abortRetries: true, lifecycleCleanupAllowed: false,
    })
    assert.deepEqual(calls, [boardURL])
  })
}

for (const [name, html, challenge] of [
  ['explicit access page', '<html><head><title>Just a moment...</title></head><body></body></html>', true],
  ['ordinary telemetry script', '<html><head><title>Netomi</title></head><body><script src="/cdn-cgi/challenge-platform/example.js"></script></body></html>', false],
]) {
  test(`Netomi classifies ${name}`, async () => {
    const calls = []
    const fetchImpl = async url => {
      calls.push(url)
      const response = new Response(html, { status: 200, headers: { 'content-type': 'text/html' } })
      Object.defineProperty(response, 'url', { value: url })
      return response
    }
    await assert.rejects(scraper.run({ fetchImpl }), error => {
      assert.equal(error.failureKind, challenge ? 'blocked_or_access_denied' : 'coverage_gap')
      const [receipt] = error.nativeCollectionEvidence.rawPages
      if (challenge) {
        assert.equal(error.httpStatus, 200)
        assert.equal(error.accessChallenge, true)
        assert.equal(error.abortRetries, true)
        assert.equal(receipt.accessChallenge, true)
        assert.equal(Object.hasOwn(receipt, 'bodyBase64'), false)
      }
      assert.equal(error.nativeCollectionEvidence.companyIndiaTotal, null)
      assert.equal(error.lifecycleCleanupAllowed, false)
      return true
    })
    assert.deepEqual(calls, [boardURL])
  })
}
