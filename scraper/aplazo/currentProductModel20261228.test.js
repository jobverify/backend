import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { CAREERS_URL, API_URL } from './nativeCollector.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-product-model-20261228.json.gz', import.meta.url))))
const bodies = packets.map(packet => {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  return bytes.toString('utf8')
})

async function replay(change = body => body) {
  let reads = 0
  const next = url => {
    const i = reads++
    assert.equal(packets[i].url, url)
    return { packet: packets[i], body: url === CAREERS_URL ? change(bodies[i]) : bodies[i] }
  }
  const jobs = await run({ now: () => '2026-12-28T17:37:40Z', fetchPage: async url => {
    const { packet, body } = next(url)
    return { status: packet.status, url: packet.responseUrl, html: body }
  }, fetchJson: async url => JSON.parse(next(url).body) })
  assert.equal(reads, 4)
  return jobs
}

test('genuine current Aplazo product-only frame allows the complete paired Ashby inventory', async () => {
  const jobs = await replay()
  const inventory = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0)
  assert.equal(inventory.surface, API_URL)
  assert.equal(inventory.listingComplete, true)
  assert.equal(inventory.indiaFacetCount, 0)
  assert.equal(inventory.reportedTotal, null)
  const observation = readSourceObservationEvidence(jobs, 'aplazo')
  assert.equal(observation.observedRecordCount, 9)
  assert.equal(observation.sourceScopeComplete, false)
})

for (const [name, from, to] of [
  ['changed component purpose', '"comp-mkg43zpd":"TPA3DCarousel"', '"comp-mkg43zpd":"ControlledJobList"'],
  ['changed iframe data URL', 'Carousel.b605841e.html', 'UnknownFrame.b605841e.html'],
]) {
  test('Aplazo holds ' + name, async () => {
    const jobs = await replay(body => {
      const changed = body.replaceAll(from, to)
      assert.notEqual(changed, body)
      return changed
    })
    const inventory = readInventoryEvidence(jobs)
    assert.equal(inventory.listingComplete, false)
    assert.match(inventory.reason, /unreviewed-active-child-document/)
  })
}
