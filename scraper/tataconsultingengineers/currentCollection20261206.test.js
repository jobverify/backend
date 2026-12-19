import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { run } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-collection-20261206.json.gz', import.meta.url))))
const corporate = 'https://www.tataconsultingengineers.com/careers/'
const board = 'https://careers.tataconsultingengineers.com/search'
const body = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
const observedIds = ['61352244', '42348444', '50088144', '61358444']

// Only the four genuinely captured detail bodies are positive evidence. A 503
// below is a deliberate negative transport control for every unobserved URL.
function replay({ change, entry = run, ...options } = {}) {
  const reads = [], counts = new Map()
  const promise = entry({ requestIntervalMs: 0, now: () => fixture.completedAt, ...options,
    fetchImpl: async (url, init) => {
      assert.equal(init.method, 'GET')
      assert.equal(init.credentials, 'omit')
      assert.equal(init.redirect, 'manual')
      assert.ok(!url.includes('/talentcommunity/apply/'), 'Application execution is outside the public inventory read')
      const index = counts.get(url) || 0
      counts.set(url, index + 1)
      reads.push(url)
      const packets = fixture.responses.filter(packet => packet.requestedURL === url || packet.requestedUrl === url)
      const original = packets[index]
      let packet
      if (original) packet = { status: original.status, headers: original.headers, url: original.responseUrl || original.finalURL, text: body(original) }
      else {
        assert.match(url, /^https:\/\/careers\.tataconsultingengineers\.com\/job\/[^/]+\/\d+\/$/, 'Only unobserved own-brand details may use a negative control')
        assert.equal(packets.length, 0, 'No extra reads may reuse an already-consumed genuine response')
        packet = { status: 503, headers: { 'content-type': 'text/html' }, url, text: 'Explicit test-only unavailable detail; no positive fixture exists.' }
      }
      change?.(packet, url, index)
      const response = new Response(packet.text, { status: packet.status, headers: packet.headers })
      Object.defineProperty(response, 'url', { value: packet.url })
      return response
    },
  })
  return { promise, reads }
}

test('Tata full collector reads every own-brand detail and reconciles membership after collection', async () => {
  const { promise, reads } = replay(), jobs = await promise
  assert.equal(jobs.length, 4, 'Listing-only records must not substitute for unobserved full native criteria')
  assert.deepEqual(jobs.map(job => job.jobId).sort(), [...observedIds].sort())
  const details = reads.filter(url => /\/job\//.test(url))
  assert.equal(details.length, 502, 'All own-brand roles need a detail attempt, beyond the former four-role sample')
  assert.equal(new Set(details).size, 502)
  assert.equal(reads.length, 546)
  assert.equal(reads[0], corporate)
  assert.equal(reads[1], board)
  const finalDetail = reads.findLastIndex(url => /\/job\//.test(url))
  assert.equal(reads.slice(finalDetail + 1).filter(url => url === board || url.includes('/tile-search-results/')).length, 21)
  assert.equal(reads.at(-1), corporate)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.nativeOpeningInventory.length, 504)
  assert.equal(audit.nativeClosingInventory.length, 504)
  assert.equal(audit.listingOpeningPaginationComplete, true)
  assert.equal(audit.listingClosingPaginationComplete, true)
  assert.equal(audit.nativeMembershipReconciled, true)
  assert.equal(audit.held.filter(record => record.stage === 'employer-scope').length, 0)
  assert.equal(audit.excludedKnownBrands.length, 2)
  assert.equal(audit.held.filter(record => record.stage === 'native-detail' && record.status === 503).length, 498)
  assert.equal(audit.sourceScopeComplete, false)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  for (const job of jobs) {
    assert.equal(job.sourceDetailComplete, true)
    assert.equal(job.sourceDetailStatus, 'complete')
    assert.equal(job.sourceDetailFailureKind, null)
    assert.equal(job.country, 'India')
    assert.equal(job.nativeEmployerLabel, 'tatacons02')
    assert.equal(job.nativeLegalEmployer, null)
    assert.equal(job.requisitionId, null)
    assert.equal(job.sourceNativeApplication.submitted, false)
    assert.equal(job.sourcePublicationClosingQualified, true)
    assert.equal(job.sourceDetailClosingQualified, false, 'A closing membership census must not claim duplicate full-detail equality')
    assert.match(job.jobDescription, /Qualification/)
    assert.ok(job.jobDescription.length > 4000)
    assert.equal(job.sourceNativeFullCriteria, job.sourceDescription)
    assert.ok(job.postingDate && job.sourceNativeDates.datePostedRaw)
    assert.ok(job.closingDate && job.sourceNativeDates.validThroughRaw)
  }
})

test('Tata retained current fixture preserves original bytes and identifies every positive detail observation', () => {
  assert.equal(fixture.synthetic, false)
  const ids = new Set()
  for (const packet of fixture.responses) {
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
    const id = /\/job\/[^/]+\/(\d+)\/$/.exec(packet.requestedURL || packet.requestedUrl)?.[1]
    if (id) ids.add(id)
  }
  assert.deepEqual([...ids].sort(), [...observedIds].sort())
})

test('Tata registered catalog runs full detail collection and preserves the unresolved inventory audit', async () => {
  const { getScraperCatalog, createCatalogScraper } = await import('../../scraper-support/providers/index.js')
  const scraper = createCatalogScraper(getScraperCatalog().find(provider => provider.source === 'tataconsultingengineers'))
  const { promise, reads } = replay({ entry: scraper.run.bind(scraper) })
  const jobs = await promise
  assert.deepEqual(jobs.map(job => job.jobId).sort(), [...observedIds].sort())
  assert.ok(jobs.every(job => job.sourceDetailComplete && job.country === 'India'))
  assert.equal(reads.filter(url => /\/job\//.test(url)).length, 502)
  assert.equal(jobs.nativeCollectionEvidence.held.length, 498)
  assert.equal(jobs.nativeCollectionEvidence.excludedKnownBrands.length, 2)
  assert.equal(jobs.nativeCollectionEvidence.nativeMembershipReconciled, true)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

for (const status of [403, 429]) test('Tata current collection stops every later read after detail HTTP ' + status, async () => {
  let deniedUrl = null
  const { promise, reads } = replay({ change: (packet, url) => {
    if (!deniedUrl && /\/job\//.test(url)) { deniedUrl = url; packet.status = status; packet.text = 'Access denied control.' }
  } })
  await assert.rejects(promise, error => error.status === status && error.abortRetries === true)
  assert.ok(deniedUrl)
  assert.equal(reads.at(-1), deniedUrl)
  assert.equal(reads.filter(url => /\/job\//.test(url)).length, 1)
})

test('Tata stops after a native HTTP 200 challenge while preserving the observed status', async () => {
  let challenged = null
  const { promise, reads } = replay({ change: (packet, url) => {
    if (!challenged && /\/job\//.test(url)) {
      challenged = url
      packet.status = 200
      packet.headers = { 'content-type': 'text/html', 'cf-mitigated': 'challenge' }
      packet.text = '<html><head><title>Just a moment</title></head><body>Challenge required</body></html>'
    }
  } })
  await assert.rejects(promise, error => error.status === 200 && error.nativeAccessDenied === true && error.abortRetries === true)
  assert.equal(reads.at(-1), challenged)
})

test('Tata closing census withholds a role whose native title changes after its detail read', async () => {
  const { promise } = replay({ change: (packet, url, index) => {
    if (url === board && index === 1) {
      assert.ok(packet.text.includes('Planning Engineer-E4-Planning-PMO'))
      packet.text = packet.text.replaceAll('Planning Engineer-E4-Planning-PMO', 'Unverified changed native role title')
    }
  } })
  const jobs = await promise
  assert.equal(jobs.length, 3)
  assert.ok(!jobs.some(job => job.jobId === '61352244'))
  assert.ok(jobs.nativeCollectionEvidence.held.some(record => record.id === '61352244' && record.stage === 'closing-membership'))
  assert.equal(jobs.nativeCollectionEvidence.nativeMembershipReconciled, false)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})

test('Tata final projection rechecks actual native expiry after the full collection', async () => {
  let closingStarted = false
  const { promise } = replay({ now: () => closingStarted ? '2026-12-11T00:00:00Z' : fixture.completedAt,
    change: (packet, url, index) => { if (url === board && index === 1) closingStarted = true },
  })
  const jobs = await promise
  assert.equal(jobs.length, 3)
  assert.ok(!jobs.some(job => job.jobId === '61358444'))
  assert.ok(jobs.nativeCollectionEvidence.held.some(record => record.id === '61358444' && /expired/.test(record.reason)))
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})

test('Tata final projection preserves a native closing date with day precision through that day', async () => {
  const nativeDay = fixture.completedAt.slice(0, 10)
  const { promise } = replay({ change: (packet, url) => {
    if (url.endsWith('/61352244/')) packet.text = packet.text.replace(/(itemprop="validThrough" content=")[^"]+/, '$1' + nativeDay)
  } })
  const jobs = await promise
  assert.equal(jobs.length, 4)
  const job = jobs.find(item => item.jobId === '61352244')
  assert.equal(job.sourceNativeDates.validThroughRaw, nativeDay)
  assert.equal(job.sourceNativeDates.recognizedExpiryFields[0].exact, false)
})

test('Tata closing publisher proof concerns the configured board rather than unrelated corporate channels', async () => {
  const { promise } = replay({ change: (packet, url, index) => {
    if (url === corporate && index === 1) packet.text = packet.text.replace('</body>', '<a href="https://example.invalid/careers">Additional recruitment information</a></body>')
  } })
  const jobs = await promise
  assert.equal(jobs.length, 4)
  assert.equal(jobs.nativeCollectionEvidence.publisherReconciled, true)
  assert.ok(!jobs.nativeCollectionEvidence.held.some(record => record.stage === 'publisher-membership'))
  assert.equal(jobs.nativeCollectionEvidence.held.length, 498)
  assert.equal(jobs.nativeCollectionEvidence.excludedKnownBrands.length, 2)
})

export { fixture, replay, body, observedIds, board, corporate }
