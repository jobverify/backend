import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'

const captured = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261218/current-inventory.json.gz', import.meta.url))))
const API = 'https://api.lever.co/v0/postings/fampay?mode=json'
const CLIENT = 'https://www.famapp.in/_next/static/chunks/2ms-o-oarw6yw.js'
const provider = getScraperCatalog().find(row => row.source === 'famapp')
function harness(mutate = () => {}) {
  const queues = new Map(), counts = new Map(), requests = []
  for (const row of captured.packets) queues.set(row.requestedUrl, [...(queues.get(row.requestedUrl) ?? []), row])
  return { queues, requests, now: () => captured.capturedAt, requestIntervalMs: 0, fetchImpl: async (input, init = {}) => {
    const url = String(input), row = queues.get(url)?.shift()
    requests.push(url)
    const count = (counts.get(url) ?? 0) + 1
    counts.set(url, count)
    assert.ok(row, 'Uncaptured request: ' + url)
    assert.equal(init.method || 'GET', row.method)
    assert.equal(init.body ?? null, row.requestBody)
    const state = { url, count, body: Buffer.from(row.bodyBase64, 'base64').toString(), status: row.status }
    mutate(state)
    return Object.defineProperty(new Response(state.body, { status: state.status, headers: row.headers }), 'url', { value: row.responseUrl })
  } }
}

test('the registered current FamApp reader retains nine full India roles and keeps the wider public-scope hold', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  const h = harness(), jobs = await createCatalogScraper(provider).run(h)
  assert.equal(jobs.length, 9)
  assert.equal(h.requests.length, 45)
  assert.ok([...h.queues.values()].every(rows => rows.length === 0))
  const originals = JSON.parse(Buffer.from(captured.packets.find(row => row.requestedUrl === API).bodyBase64, 'base64'))
  for (const job of jobs) {
    assert.deepEqual(job.sourceNativeJobRecord, originals.find(row => row.id === job.jobId))
    assert.equal(job.country, 'India')
    assert.equal(job.sourceDetailComplete, true)
    assert.equal(job.sourceScopeComplete, false)
    assert.equal(job.postingDate, null)
    assert.equal(job.sourcePublicationDate, null)
  }
  assert.equal(jobs[0].nativeCollectionEvidence.retainedResponses.length, 44)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  const assessment = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessment.indiaJobs, 9)
  assert.equal(assessment.eligibleJobs, 6)
  assert.equal(assessment.cleanupOptions.replaceExisting, false)
})

test('a changed closing native description cannot return a stale opening inventory', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  const h = harness(state => {
    if (state.url !== API || state.count !== 2) return
    const rows = JSON.parse(state.body)
    rows[0].description += '<p>Newly published mandatory qualification.</p>'
    state.body = JSON.stringify(rows)
  })
  await assert.rejects(createCatalogScraper(provider).run(h), /closing inventory or full criteria changed/)
})

test('a changed closing recruiting client cannot qualify stable native rows', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  const h = harness(state => { if (state.url === CLIENT && state.count === 2) state.body += ';window.newCareersSource="https://example.invalid/"' })
  await assert.rejects(createCatalogScraper(provider).run(h), /recruiting client profile requires review/)
  assert.equal(h.requests.filter(url => url === API).length, 1)
})

test('unknown native primary country remains held without city inference', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  const h = harness(state => {
    if (state.url !== API) return
    const rows = JSON.parse(state.body)
    rows[0].country = null
    state.body = JSON.stringify(rows)
  })
  const jobs = await createCatalogScraper(provider).run(h)
  assert.equal(jobs.length, 8)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
