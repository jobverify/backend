import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { ABVEN_DIRECTORY_URL, ABVEN_NOT_FOUND_URL, ABVEN_ROOT_URL, CAREERS_URL, run } from './script.js'

const response = (url, status, location, body = null, extraHeaders = {}) => Object.defineProperty(new Response(body, {
  status, headers: { ...extraHeaders, ...(location ? { location } : {}) },
}), 'url', { value: url })

test('Snowplow Analytics reconciles its exact unavailable Abven role and portfolio directory', async () => {
  const requests = []
  const jobs = await run({ fetchImpl: async (url, options) => {
    requests.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    if (url === CAREERS_URL || url === ABVEN_DIRECTORY_URL) return response(url, 302, '/not-found')
    if (url === ABVEN_ROOT_URL) return response(url, 302, ABVEN_DIRECTORY_URL)
    assert.equal(url, ABVEN_NOT_FOUND_URL)
    return response(url, 404, null, '<p>Page unavailable</p>')
  } })
  assert.deepEqual(requests, [CAREERS_URL, ABVEN_NOT_FOUND_URL, ABVEN_ROOT_URL, ABVEN_DIRECTORY_URL, CAREERS_URL])
  assert.deepEqual(jobs, [])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.firstParty, false)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.registeredRole.terminal.status, 404)
  assert.equal(jobs.nativeCollectionEvidence.portfolio.terminal.status, 404)
})

test('Snowplow Analytics retains a portfolio root reset independently of the exact role terminal', async () => {
  const requests = []
  const jobs = await run({ fetchImpl: async url => {
    requests.push(url)
    if (url === ABVEN_ROOT_URL) throw new TypeError('fetch failed', { cause: Object.assign(Error('read ECONNRESET'), { code: 'ECONNRESET' }) })
    if (url === CAREERS_URL) return response(url, 302, '/not-found')
    assert.equal(url, ABVEN_NOT_FOUND_URL)
    return response(url, 404, null, '<p>Page unavailable</p>')
  } })
  assert.deepEqual(requests, [CAREERS_URL, ABVEN_NOT_FOUND_URL, ABVEN_ROOT_URL, CAREERS_URL])
  assert.deepEqual(jobs.nativeCollectionEvidence.portfolio.transportFailure, { requestedUrl: ABVEN_ROOT_URL, code: 'ECONNRESET' })
  assert.equal(jobs.nativeCollectionEvidence.registeredRole.terminal.status, 404)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Snowplow Analytics stops an unverified redirect to the separate employer source', async () => {
  const requests = []
  await assert.rejects(run({ fetchImpl: async url => {
    requests.push(url)
    return response(url, 302, 'https://snowplow.io/careers')
  } }), { failureKind: 'surface_drift_or_fail_closed', abortRetries: true })
  assert.deepEqual(requests, [CAREERS_URL])
})

test('Snowplow Analytics stops a declared access challenge before reading its body or following a redirect', async () => {
  let calls = 0
  let pulls = 0
  let canceled = false
  await assert.rejects(run({ fetchImpl: async url => {
    calls += 1
    const body = new ReadableStream({
      pull() { pulls += 1 },
      cancel() { canceled = true },
    }, { highWaterMark: 0 })
    return response(url, 302, '/not-found', body, { 'cf-mitigated': 'challenge' })
  } }), { status: 302, failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.equal(calls, 1)
  assert.equal(pulls, 0)
  assert.equal(canceled, true)
})
