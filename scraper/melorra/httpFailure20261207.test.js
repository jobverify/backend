import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'
import { run, FIRST_PARTY_ROOT_URL } from './script.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-denial-20261207.json.gz', import.meta.url))))
for (const row of fixture.responses) {
  const body = Buffer.from(row.bodyBase64, 'base64')
  assert.equal(body.length, row.bytes)
  assert.equal(createHash('sha256').update(body).digest('hex'), row.sha256)
}
const held = error => {
  assert.equal(error.code, 'MELORRA_COVERAGE_GAP')
  assert.equal(error.sourceScopeComplete, false)
  assert.equal(error.lifecycleCleanupAllowed, false)
  assert.equal(error.inventoryEvidence.listingComplete, false)
  assert.equal(error.inventoryEvidence.reportedTotal, null)
  assert.equal(error.inventoryEvidence.indiaFacetCount, null)
}
const responseAt = row => Object.defineProperty(new Response(Buffer.from(row.bodyBase64, 'base64'), { status: row.status, headers: row.headers }), 'url', { value: row.url })

for (const registered of [false, true]) test((registered ? 'registered default' : 'source') + ' retains the genuine search HTTP429 and stops before any other acquisition', async () => {
  const originalFetch = globalThis.fetch, calls = []
  const fetchImpl = async url => {
    calls.push(String(url))
    const row = fixture.responses[calls.length - 1]
    assert.ok(row, 'No acquisition after the retained publisher denial')
    assert.equal(String(url), row.requestedUrl)
    return responseAt(row)
  }
  globalThis.fetch = fetchImpl
  try {
    const execute = registered ? () => createCatalogScraper(getScraperCatalog().find(row => row.source === 'melorra')).run() : () => run({ fetchImpl })
    await assert.rejects(execute(), error => {
      held(error)
      assert.equal(error.status, 429)
      assert.equal(error.cause.status, 429)
      assert.equal(error.requestedUrl, fixture.responses[3].requestedUrl)
      assert.deepEqual(classifyScraperError(error), { softFailure: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
      assert.equal(error.retainedResponses.length, 3)
      assert.equal(error.softFailureRecruitmentRecovery, undefined)
      return true
    })
    assert.deepEqual(calls, fixture.responses.map(row => row.requestedUrl))
  } finally { globalThis.fetch = originalFetch }
})

for (const [status, kind] of [[403, 'blocked_or_access_denied'], [503, 'network_or_timeout'], [301, 'surface_drift_or_fail_closed']]) {
  test('HTTP' + status + ' keeps its physical failure classification and cancels its unread body', async () => {
    let cancelled = false, calls = 0
    await assert.rejects(run({ fetchImpl: async url => {
      calls++
      const response = Object.defineProperty(new Response('synthetic HTTP status control', { status, headers: { 'retry-after': '60' } }), 'url', { value: url })
      response.body.cancel = async () => { cancelled = true }
      return response
    } }), error => {
      held(error)
      assert.equal(error.status, status)
      assert.equal(error.cause.status, status)
      assert.equal(classifyScraperError(error).failureKind, kind)
      if (status === 503) assert.equal(error.retryDelayMs, 60000)
      return true
    })
    assert.equal(cancelled, true)
    assert.equal(calls, 1)
  })
}

test('an HTTP200 challenge header remains an access failure before corporate parsing', async () => {
  await assert.rejects(run({ fetchImpl: async url => Object.defineProperty(new Response('synthetic challenge control', { status: 200, headers: { 'cf-mitigated': 'challenge' } }), 'url', { value: url }) }), error => {
    held(error)
    assert.equal(error.status, 200)
    assert.equal(error.accessChallenge, true)
    assert.equal(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
    return true
  })
})

test('an ordinary HTTP200 response with a foreign final URL still remains an identity hold', async () => {
  await assert.rejects(run({ fetchImpl: async () => Object.defineProperty(new Response('synthetic redirect identity control', { status: 200 }), 'url', { value: 'https://foreign.invalid/' }) }), error => {
    held(error)
    assert.equal(error.status, undefined)
    assert.equal(error.inventoryEvidence.surface, FIRST_PARTY_ROOT_URL)
    assert.equal(classifyScraperError(error).failureKind, 'surface_drift_or_fail_closed')
    return true
  })
})
