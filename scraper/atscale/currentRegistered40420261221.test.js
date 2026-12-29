import test from 'node:test'
import assert from 'node:assert/strict'
import { CAREERS_URL } from './script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { withRetry, getRetryMetadata } from '../../scraper-support/utils/retry.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'

test('AtScale registered HTTP 404 preserves native failure without generic recovery acquisition', async t => {
  // Deliberate negative transport input, not captured vacancy evidence.
  const body = 'Controlled AtScale HTTP 404 boundary'
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url: String(url), method: init.method, redirect: init.redirect, credentials: init.credentials })
    if (calls.length > 1) throw Object.assign(new Error('Controlled generic recovery acquisition was reached'), {
      code: 'SCRAPER_RUNTIME_ASSET_INVALID', failureKind: 'configuration_error', abortRetries: true,
    })
    assert.equal(String(url), CAREERS_URL)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    const response = new Response(body, { status: 404,
      headers: { 'content-type': 'text/html; charset=utf-8', 'content-length': String(Buffer.byteLength(body)) } })
    Object.defineProperty(response, 'url', { value: CAREERS_URL })
    return response
  })
  const provider = getScraperCatalog().find(row => row.source === 'atscale')
  assert.ok(provider)
  assert.match(provider.modulePath.replaceAll('\\', '/'), /\/atscale\/script\.js$/)
  const scraper = createCatalogScraper(provider)
  const signal = AbortSignal.timeout(10000)
  let attempts = 0, failure
  try {
    await withRetry(() => { attempts++; return scraper.run({ signal }) }, {
      attempts: 3, baseDelayMs: 0, signal, label: 'atscale-registered-404',
    })
  } catch (error) { failure = error }
  t.diagnostic(JSON.stringify({ attempts, calls }))
  assert.ok(failure, 'The native HTTP 404 must remain a failure')
  assert.deepEqual(calls.map(call => call.url), [CAREERS_URL], 'No generic recovery acquisition follows the native terminal response')
  assert.equal(attempts, 1)
  assert.equal(getRetryMetadata(failure).attemptsUsed, 1)
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(failure.abortRetries, true)
  assert.equal(failure.status, 404)
  assert.equal(failure.httpStatus, 404)
  assert.equal(failure.requestedUrl, CAREERS_URL)
  assert.equal(failure.responseUrl, CAREERS_URL)
  assert.equal(classifyScraperError(failure).failureKind, 'surface_drift_or_fail_closed')
  assert.equal(failure.lifecycleCleanupAllowed, false)
  assert.equal(failure.sourceScopeComplete, false)
  assert.equal(Object.hasOwn(failure.cause, 'softFailureRecruitmentRecovery'), false)
  const evidence = failure.cause.nativeEvidence
  assert.equal(evidence.retainedResponses.length, 1)
  assert.equal(Buffer.from(evidence.retainedResponses[0].rawBodyBase64, 'base64').toString('utf8'), body)
  assert.equal(evidence.retainedResponses[0].status, 404)
  assert.equal(evidence.verifiedZeroInventory, false)
  assert.equal(evidence.rawJobs, null)
})
