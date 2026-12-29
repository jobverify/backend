import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261228.json.gz', import.meta.url))))
for (const packet of fixture.packets) {
  assert.equal(createHash('sha256').update(fixture.bodies[packet.retainedSha256]).digest('hex'), packet.retainedSha256)
}
const provider = getScraperCatalog().find(row => row.source === 'e2logysoftwaresolutions')
const scraper = createCatalogScraper(provider)
const asset = fixture.publishedPrograms[0].url
// The original evidence captured the closing index before the closing role reads.
// The registered collector compares closing roles before rechecking the index.
const packets = [0, 1, 2, 3, 5, 6, 4, 7].map(index => fixture.packets[index])
const replay = async (edit = body => body) => {
  let reads = 0
  const jobs = await scraper.run({ now: () => '2026-12-28T18:56:38.000Z', fetchImpl: async (url, init) => {
    const packet = packets[reads++]
    assert.equal(url, packet?.url)
    assert(init.method === 'GET' && init.redirect === 'manual' && init.credentials === 'omit')
    const headers = { 'content-type': packet.contentType, ...(packet.location ? { location: packet.location } : {}) }
    const body = edit(fixture.bodies[packet.retainedSha256])
    const response = new Response(body, { status: packet.status, headers })
    Object.defineProperty(response, 'url', { value: packet.finalUrl })
    return response
  } })
  assert.equal(reads, packets.length)
  return jobs
}

test('e2logy reconciles the two current India roles against the new exact program pair', async () => {
  const jobs = await replay()
  assert.deepEqual(jobs.map(job => job.location).sort(), ['Ahmedabad, India', 'Noida, India'])
  assert(jobs.every(job => job.sourceDetailComplete && job.sourceDescription.length > 1000
    && job.sourceApplicationHandoff.activationVerified === false && !job.lifecycleCleanupAllowed))
  assert.equal(jobs.nativeCollectionEvidence.nativeOpeningClosingCriteriaMatch, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('the e2logy current map cannot authorize an unknown program declaration', async () => {
  await assert.rejects(replay(body => body.replace(asset, asset.replace('.js', '.unreviewed.js'))), /program declaration authority/)
})

test('the e2logy current declarations cannot authorize altered inline map bytes', async () => {
  await assert.rejects(replay(body => body.replace('fingerPrintJSONForCDNPath = {', 'fingerPrintJSONForCDNPath = {"extra.js":"extra.js",')),
    /inline program authority/)
})
