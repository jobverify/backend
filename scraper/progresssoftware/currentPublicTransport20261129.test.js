import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const home = 'https://www.progress.com/company/careers'
const responseAt = (url, body, status = 200, headers = {}) => {
  const originalHeaders = new Headers(headers)
  if (status === 200 && !originalHeaders.has('content-type')) originalHeaders.set('content-type', 'text/html')
  const response = new Response(body, { status, headers: originalHeaders })
  Object.defineProperty(response, 'url', { value: url })
  return response
}
async function withFetch(fetchImpl, operation) {
  const original = globalThis.fetch
  globalThis.fetch = fetchImpl
  try { return await operation() } finally { globalThis.fetch = original }
}

for (const [name, status, headers] of [
  ['HTTP403', 403, {}],
  ['HTTP429', 429, { 'Retry-After': '30' }],
  ['HTTP200 Cloudflare challenge', 200, { 'cf-mitigated': 'challenge' }],
  ['HTTP200 AWS challenge', 200, { 'x-amzn-waf-action': 'challenge' }],
]) test(`Progress preserves ${name} as a typed access denial before parsing employer content`, async () => {
  let calls = 0
  await withFetch(async url => {
    calls++
    assert.equal(url, home)
    return responseAt(url, '<html><title>Access check</title></html>', status, headers)
  }, async () => {
    await assert.rejects(run(), error => {
      assert.equal(error.status, status)
      assert.equal(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
      assert.equal(classifyScraperError(error).softFailure, true)
      assert.equal(error.abortRetries, true)
      return true
    })
  })
  assert.equal(calls, 1)
})

test('Progress uses manual redirect admission before a response can navigate to another authority', async () => {
  let foreignTransportAttempts = 0
  await withFetch(async (url, options) => {
    assert.equal(url, home)
    if (options.redirect !== 'manual') {
      foreignTransportAttempts++
      return responseAt('https://foreign.example/careers', '<html>Unrelated publisher</html>')
    }
    return responseAt(url, '', 301, { Location: 'https://foreign.example/careers' })
  }, async () => {
    await assert.rejects(run())
  })
  assert.equal(foreignTransportAttempts, 0)
})

test('Progress cancels a response that arrives after an opaque caller abort', async () => {
  const caller = new AbortController()
  let resolveFetch, bodyController, canceled = 0
  const body = new ReadableStream({ start(controller) { bodyController = controller }, cancel() { canceled++ } })
  await withFetch(() => new Promise(resolve => { resolveFetch = resolve }), async () => {
    const pending = run({ signal: caller.signal })
    await new Promise(resolve => setImmediate(resolve))
    caller.abort(null)
    await assert.rejects(pending, error => error === null)
    resolveFetch(responseAt(home, body))
    await new Promise(resolve => setTimeout(resolve, 25))
    try { assert.equal(canceled, 1) } finally { try { bodyController.close() } catch {} }
  })
})

const genuine = () => JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-public-20261129.json.gz', import.meta.url))))
function genuineFetch() {
  const fixture = genuine(), calls = []
  const fetchImpl = async (url, options) => {
    calls.push(String(url))
    let packet = fixture.packets[String(url)]
    assert.ok(packet, `Undeclared public request ${url}`)
    let finalUrl = packet.finalUrl
    if (packet.status === 301 && options.redirect !== 'manual') {
      finalUrl = new URL(packet.headers.location, url).href
      packet = fixture.packets[finalUrl]
      assert.ok(packet, `Undeclared redirect target ${finalUrl}`)
    }
    return responseAt(finalUrl, Buffer.from(packet.bodyBase64, 'base64'), packet.status, packet.headers)
  }
  fetchImpl.calls = calls
  return fetchImpl
}

test('Progress preserves ten genuine India roles while holding unqualified company scope and cleanup', async () => {
  let audit
  await withFetch(genuineFetch(), async () => {
    const jobs = await run({ onAudit: value => { audit = value } })
    assert.deepEqual(jobs.map(job => job.jobId).sort(), [
      'o7nIAfww', 'oCjGAfwV', 'oXxuAfwi', 'ocV7Afwy', 'ogKzAfwT',
      'ogsMAfwO', 'okfRzfwJ', 'olyyAfwL', 'opmPAfwU', 'opzFAfwX',
    ].sort())
    assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete === true))
    assert.ok(jobs.every(job => job.sourceScopeComplete === false && job.lifecycleCleanupAllowed === false))
    assert.equal(readInventoryEvidence(jobs).listingComplete, false)
    assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
    assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
    assert.equal(readSourceObservationEvidence(jobs, 'progresssoftware').observedVacancyCount, 24)
    assert.equal(audit.records.length, 24)
    assert.equal(audit.documents.length, 26)
    assert.equal(audit.companyGlobalTotal, null)
    assert.equal(audit.closingReconciled, false)
  })
})

test('Progress preserves an opaque caller abort raised by its audit callback', async () => {
  const caller = new AbortController()
  await withFetch(genuineFetch(), async () => {
    await assert.rejects(run({ signal: caller.signal, onAudit: () => caller.abort(null) }), error => error === null)
  })
})

test('Progress enforces its streaming byte limit and cancels its owned reader', async () => {
  let canceled = 0
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(4 * 1024 * 1024 + 1).fill(97)) },
    pull(controller) { return new Promise(resolve => setTimeout(() => { try { controller.close() } catch {} resolve() }, 10)) },
    cancel() { canceled++ },
  })
  await withFetch(async url => responseAt(url, body), async () => {
    await assert.rejects(run({ timeoutMs: 1000 }), /byte limit|oversized/)
  })
  assert.equal(canceled, 1)
})

test('Progress keeps opaque native posting IDs separate from unavailable formal requisitions', async () => {
  await withFetch(genuineFetch(), async () => {
    const jobs = await run()
    assert.equal(jobs.length, 10)
    assert.ok(jobs.every(job => job.requisitionId === null && job.sourceNativePostingId === job.jobId))
  })
})
