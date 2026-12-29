import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-publisher-20261226.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(value => value.source === 'springworks')

function replay(t, changeBoard = html => html) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const packet = packets[calls.length % packets.length]
    assert.equal(url, packet.url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    calls.push(url)
    const original = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
    const body = packet.url === packets.at(-1).url ? changeBoard(original) : original
    return Object.defineProperty(new Response(body, { status: packet.status, headers: packet.headers }), 'url', { value: packet.responseUrl })
  })
  return calls
}

test('Springworks registered source reconciles the SpringVerify title with its existing Goodfit tenant', async t => {
  const calls = replay(t)
  const jobs = await createCatalogScraper(provider).run()
  assert.equal(calls.length, 8)
  assert.equal(jobs.length, 0)
  assert.equal(readSourceObservationEvidence(jobs, 'springworks').observedRecordCount, 8)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.wholeObservedNativeRowsClosingReconciled, true)
  assert.ok(jobs.nativeCollectionEvidence.observations.every(observation => observation.country === null
    && observation.nativeRecord.organization.name === 'SpringVerify'
    && observation.nativeRecord.organization.slug === 'springworks'))
})

test('Springworks rejects a reviewed title label that conflicts with the native tenant name', async t => {
  const calls = replay(t, html => {
    const changed = html.replace('<title>SpringVerify Careers: 8 Open Jobs | Goodfit</title>', '<title>Springworks Careers: 8 Open Jobs | Goodfit</title>')
    assert.notEqual(changed, html)
    return changed
  })
  await assert.rejects(createCatalogScraper(provider).run(), /Native row tenant label changed/)
  assert.equal(calls.length, 4)
})
