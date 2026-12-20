import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { run, CAREERS_URL, JOBS_PAGE_URL } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'

export const originals = ['careers', 'jobs'].map(name => JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-' + name + '-20261220.json.gz', import.meta.url)))))
export function exchange(t, alter = value => value) {
  const reads = [], saved = globalThis.fetch
  const fetchImpl = async (input, init) => {
    const url = String(input), packet = originals.find(value => value.url === url)
    assert(packet, 'Only the two existing public pages are admitted')
    assert(reads.length < 4, 'No fifth request in the native four-read cohort')
    reads.push({ url, init })
    const body = alter(Buffer.from(packet.bodyBase64, 'base64').toString('utf8'), url, reads.length)
    return Object.defineProperty(new Response(body, { status: 200, headers: packet.headers }), 'url', { value: url })
  }
  globalThis.fetch = fetchImpl; t.after(() => { globalThis.fetch = saved })
  return { reads, fetchImpl }
}

test('eNoah current explicit zero carries fresh configured-board inventory after closing', async t => {
  const mock = exchange(t), jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  assert.equal(jobs.length, 0)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory?.status, 'verified-empty'); assert.equal(inventory.listingComplete, true)
  assert.equal(inventory.reportedTotal, 0); assert.equal(inventory.indiaFacetCount, 0)
  assert.equal(inventory.surface, JOBS_PAGE_URL); assert.equal(inventory.pagesFetched, 2)
  assert.ok(Date.parse(inventory.verifiedAt)); assert.equal(mock.reads.length, 4)
  assert.equal(jobs.nativeCollectionEvidence.rawNativeDocuments.length, 4)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  for (const read of mock.reads) { assert.equal(read.init.method, 'GET'); assert.equal(read.init.redirect, 'manual'); assert.equal(read.init.credentials, 'omit') }
})

test('eNoah registered native empty result passes the actual persistence-free pipeline boundary', async t => {
  const mock = exchange(t), provider = getScraperCatalog().find(row => row.source === 'enoahisolution')
  const jobs = await createCatalogScraper(provider).run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  const assessment = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessment.runnerOutcome.success, true)
  assert.equal(assessment.zeroJobEvidence, 'verified-empty')
  assert.deepEqual(assessment.cleanupOptions, {})
  assert.equal(mock.reads.length, 4)
})

test('eNoah empty text in a hidden result container cannot prove zero', async t => {
  const mock = exchange(t, (html, url) => url === JOBS_PAGE_URL ? html.replace('class="awsm-jobs-none-container"', 'hidden class="awsm-jobs-none-container"') : html)
  await assert.rejects(run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), /native.*(?:zero|empty|visible)/i)
})

test('eNoah a nonempty native search cannot qualify the entire configured board', async t => {
  const mock = exchange(t, (html, url) => url === JOBS_PAGE_URL ? html.replace('name="jq" value=""', 'name="jq" value="India"') : html)
  await assert.rejects(run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), /native.*(?:filter|search|unfiltered)/i)
})

test('eNoah a closing zero changed to a live role is never an empty inventory', async t => {
  const mock = exchange(t, (html, url, n) => url === JOBS_PAGE_URL && n === 4 ? html.replace('We currently have no job openings', 'Software Engineer — Apply now') : html)
  await assert.rejects(run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), /native.*(?:zero|empty|vacanc)/i)
  assert.equal(mock.reads.length, 4)
})

test('eNoah an additional native apply link contradicts the empty publication', async t => {
  const mock = exchange(t, (html, url) => url === JOBS_PAGE_URL ? html.replace('</body>', '<a href="https://enoahisolution.com/careers/jobs/engineer/">Apply now</a></body>') : html)
  await assert.rejects(run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), /native.*(?:zero|vacanc|apply)/i)
})

test('eNoah current entry honors preabort before reading legacy callback getters', async () => {
  const controller = new AbortController(), reason = Object.freeze({ enoah: 'before-getters' }); controller.abort(reason)
  let getters = 0
  await assert.rejects(run({ signal: controller.signal, get fetchText() { getters++; throw Error('Unwanted callback getter') } }), error => error === reason)
  assert.equal(getters, 0)
})

test('eNoah current source budget includes an option getter before any read', async t => {
  const mock = exchange(t)
  await assert.rejects(run({ sourceTimeoutMs: 10, get requestTimeoutMs() { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); return 1000 }, fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), error => error.name === 'TimeoutError')
  assert.equal(mock.reads.length, 0)
})

test('eNoah true registered default owns one denied request without reading its body', async t => {
  const saved = globalThis.fetch; let reads = 0, entityReads = 0, cancellations = 0
  globalThis.fetch = async (url, init) => {
    reads++; assert.equal(url, CAREERS_URL); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    return { url, status: 403, headers: new Headers(), body: { getReader() { entityReads++; throw Error('Denied body') }, cancel() { cancellations++; return Promise.resolve() } } }
  }
  t.after(() => { globalThis.fetch = saved })
  const provider = getScraperCatalog().find(row => row.source === 'enoahisolution')
  await assert.rejects(createCatalogScraper(provider).run(), error => error.httpStatus === 403 && error.nativeCollectionEvidence.source === 'enoahisolution')
  assert.equal(reads, 1); assert.equal(entityReads, 0); assert.equal(cancellations, 1)
})
