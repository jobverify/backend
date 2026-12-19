import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-retired-legacy-20261207.json.gz', import.meta.url))))
const legacy = 'https://smarthealthglobal.in/', canonical = 'https://shgtechnologies.com/'
const transport = (change = () => {}) => {
  let reads = 0
  const calls = []
  return { calls, fetchImpl: async (url, init) => {
    const row = structuredClone(fixture.originals[reads % fixture.originals.length])
    reads++
    assert.equal(String(url), row.requestedURL)
    assert.equal(init.method || 'GET', 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    calls.push(String(url))
    change(row, reads)
    const response = new Response(Buffer.from(row.bodyBase64, 'base64'), { status: row.status, headers: row.headers })
    Object.defineProperty(response, 'url', { value: row.finalURL })
    return response
  } }
}

test('a retired legacy 404 no longer prevents the configured canonical publisher from being reviewed', async () => {
  const io = transport()
  const provider = getScraperCatalog().find(row => row.source === 'smarthealthglobaltechnologies')
  const jobs = await createCatalogScraper(provider).run({ fetchImpl: io.fetchImpl, requestIntervalMs: 0 })
  assert.deepEqual(jobs, [])
  assert.equal(io.calls.length, 8)
  assert.equal(io.calls.filter(url => url === canonical).length, 2)
  const inventory = readInventoryEvidence(jobs), audit = jobs.nativeCollectionEvidence
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(audit.legacySiteUnavailable, true)
  assert.equal(audit.observedEmployerVacancyCount, null)
  assert.equal(audit.fullNativeClosingEqual, false)
  assert.equal(audit.legacyBodyClosingQualified, false)
  assert.equal(audit.originalModels.opening.originals[0].status, 404)
  assert.equal(audit.originalModels.closing.originals[0].status, 404)
  assert.ok(audit.originalModels.opening.originals[1].body.includes('SHG Technologies Pvt. Ltd.'))
  assert.equal(audit.acquisition.receipts[0].bodyComplete, false)
})

test('a failure on the configured canonical publisher remains an exact HTTP failure', async () => {
  const io = transport((row, count) => { if (count === 2) row.status = 404 })
  await assert.rejects(run({ fetchImpl: io.fetchImpl, requestIntervalMs: 0 }), error => error.status === 404 && error.requestedUrl === canonical)
  assert.equal(io.calls.length, 2)
})

for (const [name, change, expected] of [
  ['denied legacy publisher', row => { row.status = 403 }, error => error.status === 403 && error.failureKind === 'blocked_or_access_denied'],
  ['challenge-marked legacy 404', row => { row.headers['cf-mitigated'] = 'challenge' }, error => error.status === 404 && error.accessChallenge === true],
  ['foreign legacy response identity', row => { row.finalURL = 'https://other.example/' }, error => error.status === 404 && error.responseUrl === 'https://other.example/'],
  ['an unreviewed legacy redirect', row => { row.status = 302; row.headers.location = canonical }, error => error.status === 302],
]) test('the retired-route repair does not fall through ' + name, async () => {
  const io = transport((row, count) => { if (count === 1) change(row) })
  await assert.rejects(run({ fetchImpl: io.fetchImpl, requestIntervalMs: 0 }), expected)
  assert.deepEqual(io.calls, [legacy])
})

test('a new successful legacy page still requires its own reviewed employer handoff', async () => {
  const io = transport((row, count) => { if (count === 5) row.status = 200 })
  await assert.rejects(run({ fetchImpl: io.fetchImpl, requestIntervalMs: 0 }), /legacy bridge identity changed|legal publisher\/legacy bridge identity changed/)
  assert.equal(io.calls.length, 5)
})

test('caller cancellation at the missing legacy response prevents canonical fallback', async () => {
  const caller = new AbortController(), reason = Object.freeze({ owner: 'retired-legacy-caller' })
  const io = transport((_row, count) => { if (count === 1) caller.abort(reason) })
  await assert.rejects(run({ signal: caller.signal, fetchImpl: io.fetchImpl, requestIntervalMs: 0 }), error => error === reason)
  assert.deepEqual(io.calls, [legacy])
})

test('404 properties on a transport exception cannot impersonate an observed legacy HTTP response', async () => {
  const reason = Object.assign(Error('transport failed without an HTTP response'), { status: 404, requestedUrl: legacy, responseUrl: legacy })
  const io = transport((_row, count) => { if (count === 1) throw reason })
  await assert.rejects(run({ fetchImpl: io.fetchImpl, requestIntervalMs: 0 }), error => error === reason)
  assert.deepEqual(io.calls, [legacy])
})
