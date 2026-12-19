import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { SOURCE, COMPANY, HOMEPAGE_URL, CAREERS_URL, createZeonChargingScraper } from './script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const captured = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-closing-20261206.json.gz', import.meta.url))))

test.beforeEach(t => t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected live network request')))

test('Zeon public entry point identifies its current configured first-party careers source', () => {
  assert.equal(SOURCE, 'zeoncharging')
  assert.equal(COMPANY, 'Zeon Electric Pvt Ltd')
  assert.equal(HOMEPAGE_URL, 'https://zeoncharging.com/')
  assert.equal(CAREERS_URL, 'https://zeoncharging.com/careers')
})

test('registered Zeon scraper closes the captured current three-role public inventory', async () => {
  let requestCount = 0
  const fetchImpl = async (url, init) => {
    const packet = captured.responses[requestCount++]
    assert.ok(packet, 'Only the actual captured request sequence is allowed')
    assert.equal(String(url), packet.url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    const response = new Response(Buffer.from(packet.rawBodyBase64, 'base64'), {
      status: packet.status,
      headers: packet.headers,
    })
    return Object.defineProperty(response, 'url', { value: packet.finalUrl })
  }
  const provider = getScraperCatalog().find(item => item.source === SOURCE)
  assert.ok(provider)
  const jobs = await createCatalogScraper(provider).run({ fetchImpl, requestIntervalMs: 0 })
  assert.equal(requestCount, captured.responses.length)
  assert.equal(requestCount, 32)
  assert.deepEqual(jobs.map(job => job.jobId), ['186005', '186006', '186003'])
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete && job.sourceScopeComplete))
  assert.ok(jobs.every(job => job.applicationSubmitted === false))
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 3)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, true)
})

for (const callback of ['fetchText', 'fetchPage', 'extractRenderedJobs']) {
  test('Zeon rejects metadata-free ' + callback + ' before invoking it', async () => {
    let called = false
    await assert.rejects(createZeonChargingScraper().run({
      [callback]: async () => { called = true; return [] },
    }), /metadata-aware fetchImpl/)
    assert.equal(called, false)
  })
}

test('Zeon preserves caller cancellation before any network request', async () => {
  const caller = new AbortController()
  const reason = Object.freeze({ owner: 'registered-zeon-caller' })
  caller.abort(reason)
  await assert.rejects(createZeonChargingScraper().run({ signal: caller.signal }), error => error === reason)
})
