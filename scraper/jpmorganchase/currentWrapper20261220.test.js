import test from 'node:test'
import assert from 'node:assert/strict'
import { run, createJPMorganChaseScraper } from './script.js'
import { exchange, listing, detail } from '../chaseindia/currentOracle20261220.test.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'

const setTransport = (t, fetchImpl) => {
  const original = globalThis.fetch; globalThis.fetch = fetchImpl
  t.after(() => { globalThis.fetch = original })
}

test('JPMorgan Chase current wrapper uses the current collector and preserves its complete inventory', async t => {
  const mock = exchange(); setTransport(t, mock.fetchImpl)
  const jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  assert.equal(jobs.length, 1); assert.equal(jobs[0].source, 'jpmorganchase')
  assert.equal(jobs[0].company, 'JPMorgan Chase'); assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(jobs.nativeCollectionEvidence.source, 'jpmorganchase')
  assert.equal(jobs.nativeCollectionEvidence.delegatedSource, 'chaseindia')
  assert.equal(mock.reads.length, 13)
  for (const { init } of mock.reads) { assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit') }
})

test('JPMorgan Chase current factory merges supported options and preserves partial observations', async t => {
  const first = listing.items[0].requisitionList[0], second = { ...first, Id: String(Number(first.Id) + 1) }
  const mock = exchange({ listingPayload: { ...listing, items: [{ ...listing.items[0], TotalJobsCount: 2, requisitionList: [first, second] }] } })
  setTransport(t, mock.fetchImpl)
  let nowCalls = 0
  const jobs = await createJPMorganChaseScraper({ maxJobs: 1, now: () => { nowCalls++; return '2026-12-20T01:00:00.000Z' } }).run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  assert.equal(jobs.length, 1); assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].sourceScopeComplete, false); assert.equal(jobs[0].lifecycleCleanupAllowed, false)
  assert.equal(jobs[0].scrapedAt, '2026-12-20T01:00:00.000Z'); assert.equal(nowCalls, 1)
  const observed = readSourceObservationEvidence(jobs, 'jpmorganchase')
  assert.equal(observed.observedVacancyCount, 2); assert.equal(observed.source, 'jpmorganchase')
  assert.equal(jobs.nativeCollectionEvidence.source, 'jpmorganchase')
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('JPMorgan Chase current detail denial retains wrapper ownership and stops its cohort', async t => {
  let bodyReads = 0, cancelled = 0
  const mock = exchange({ alter: ({ key, packet }) => key === 'detail' ? { status: 403, url: packet.url, headers: new Headers(), body: { getReader() { bodyReads++; throw Error('Denied entity must remain unread') }, cancel() { cancelled++; return Promise.resolve() } } } : null })
  setTransport(t, mock.fetchImpl)
  await assert.rejects(run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), error => error.httpStatus === 403 && error.nativeCollectionEvidence.source === 'jpmorganchase' && error.abortRetries === true)
  assert.equal(mock.reads.length, 7); assert.equal(bodyReads, 0); assert.equal(cancelled, 1)
})

test('JPMorgan Chase factory preabort precedes factory fallback option getters', async () => {
  const controller = new AbortController(), reason = Object.freeze({ wrapper: 'preabort' }); controller.abort(reason)
  let getters = 0
  const instance = createJPMorganChaseScraper({ signal: controller.signal, get maxPages() { getters++; return 1 } })
  await assert.rejects(instance.run(), error => error === reason)
  assert.equal(getters, 0)
})

test('JPMorgan Chase current option abort does not reach a fallback getter', async () => {
  const controller = new AbortController(), reason = Object.freeze({ wrapper: 'getter-abort' })
  let fallbacks = 0
  const instance = createJPMorganChaseScraper({ signal: controller.signal, get requestTimeoutMs() { fallbacks++; return 1000 } })
  await assert.rejects(instance.run({ get requestTimeoutMs() { controller.abort(reason); return undefined } }), error => error === reason)
  assert.equal(fallbacks, 0)
})

test('JPMorgan Chase current option deadline expires before a fallback getter', async () => {
  let fallbacks = 0
  const instance = createJPMorganChaseScraper({ sourceTimeoutMs: 10, get requestTimeoutMs() { fallbacks++; return 1000 } })
  await assert.rejects(instance.run({ get requestTimeoutMs() {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25)
    return undefined
  } }), error => error.name === 'TimeoutError')
  assert.equal(fallbacks, 0)
})

test('JPMorgan Chase true registered default makes one manual anonymous request and owns its denial', async t => {
  let requests = 0, bodyReads = 0
  setTransport(t, async (url, init) => {
    requests++; assert.equal(url, 'https://www.jpmorganchase.com/careers')
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    return { status: 403, url, headers: new Headers(), body: { getReader() { bodyReads++; throw Error('No denied body') }, cancel() { return Promise.resolve() } } }
  })
  const provider = getScraperCatalog().find(row => row.source === 'jpmorganchase')
  await assert.rejects(createCatalogScraper(provider).run(), error => error.httpStatus === 403 && error.nativeCollectionEvidence.source === 'jpmorganchase')
  assert.equal(requests, 1); assert.equal(bodyReads, 0)
})

test('JPMorgan Chase current shared detail still matches the genuine native role', async t => {
  const mock = exchange(); setTransport(t, mock.fetchImpl)
  const jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  assert.equal(jobs[0].jobId, detail.items[0].Id); assert.equal(jobs[0].title, detail.items[0].Title)
  assert.equal(jobs[0].country, 'India'); assert.ok(jobs[0].jobDescription.includes('Financial'))
})
