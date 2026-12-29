import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { CAREERS_URL, JOBS_API_URL, WORKDAY_BOARD_URL, buildUnfilteredJobsRequestBody, run } from './script.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { resolveZeroJobOutcome } from '../../scraper-support/runner.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = new URL('./test-data/current-empty-board-20261228.json.gz', import.meta.url)
const { responses } = JSON.parse(gunzipSync(readFileSync(fixture)))
const packets = new Map(responses.map(packet => {
  assert.equal(createHash('sha256').update(packet.body).digest('hex'), packet.sha256)
  assert.equal(packet.requestedUrl, packet.url)
  return [packet.url, packet]
}))
const now = () => '2026-12-28T17:18:18.500Z'

// Only the first GET/GET/POST sequence was captured in the failing run. The
// tests reuse those genuine bytes for hypothetical synchronized closing reads.
const replay = (t, alter = () => {}) => {
  const reads = []
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const url = String(input)
    const original = packets.get(url)
    assert.ok(original, `Uncaptured public request ${url}`)
    assert.equal(init.method ?? 'GET', original.method)
    assert.equal(init.body ?? null, original.requestBody)
    if (url === JOBS_API_URL) assert.equal(init.body, buildUnfilteredJobsRequestBody())
    const read = reads.filter(value => value === url).length
    reads.push(url)
    const packet = { ...original }
    alter(packet, read)
    const response = new Response(packet.body, { status: packet.status, headers: { 'content-type': packet.contentType } })
    Object.defineProperties(response, { url: { value: packet.url }, redirected: { value: false } })
    return response
  })
  return reads
}

test('registered Aptos independently reconciles the empty public board when Workday omits all facets', async t => {
  const reads = replay(t)
  const provider = getScraperCatalog().find(row => row.source === 'aptosindia')
  const registered = createCatalogScraper(provider)
  const jobs = await registered.run({ now: () => new Date().toISOString() })
  assert.deepEqual(reads, [CAREERS_URL, WORKDAY_BOARD_URL, JOBS_API_URL, JOBS_API_URL, JOBS_API_URL, CAREERS_URL])
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.listingComplete, true)
  assert.equal(evidence.reportedTotal, 0)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(jobs.nativeCollectionEvidence.complete, true)
  assert.equal(resolveZeroJobOutcome(registered, jobs, []), 'fetched-zero')
})

test('Aptos does not treat a nonempty board with absent facets as the empty discovery envelope', async t => {
  replay(t, packet => {
    if (packet.url === JOBS_API_URL) packet.body = JSON.stringify({ ...JSON.parse(packet.body), total: 1 })
  })
  await assert.rejects(run({ now }), /verified India Workday facet changed materially/)
})

test('Aptos does not accept a nonpublic empty envelope', async t => {
  replay(t, packet => {
    if (packet.url === JOBS_API_URL) packet.body = JSON.stringify({ ...JSON.parse(packet.body), userAuthenticated: true })
  })
  await assert.rejects(run({ now }), /verified India Workday facet changed materially/)
})

test('a changed native closing page withholds Aptos empty-inventory evidence', async t => {
  const reads = replay(t, (packet, read) => {
    if (packet.url === JOBS_API_URL && read === 2) packet.body = JSON.stringify({ ...JSON.parse(packet.body), total: 1 })
  })
  const jobs = await run({ now })
  assert.equal(reads.filter(url => url === JOBS_API_URL).length, 3)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})

test('the empty Aptos board cannot authorize cleanup after withdrawal of the corporate handoff', async t => {
  replay(t, (packet, read) => {
    if (packet.url === CAREERS_URL && read === 1) {
      packet.body = packet.body.replaceAll(WORKDAY_BOARD_URL, 'https://unrelated.invalid/jobs')
    }
  })
  const jobs = await run({ now })
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})
