import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createAlphavectorScraper } from './script.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-native-20261206.json.gz', import.meta.url))))

test('the registered provider uses the current employer-declared site and preserves its unresolved country hold', async () => {
  const provider = getScraperCatalog().find(row => row.source === 'alphavector'), calls = []
  const jobs = await createCatalogScraper(provider).run({ fetchImpl: async (url, options = {}) => {
    calls.push(url)
    assert.equal(options.method, 'GET')
    const packet = fixture.packets.find(row => row.url === url)
    assert.ok(packet, 'Unexpected live request: ' + url)
    const response = new Response(packet.body, { status: 200, headers: packet.headers })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } })
  assert.equal(jobs.length, 2)
  assert.equal(provider.companyCareerPage, 'https://www.outdoors91.com/career')
  assert.equal(provider.companyDomain, 'outdoors91.com')
  assert.equal(jobs.nativeCollectionEvidence.heldRecords[0].title, 'Graphic Designer')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(calls.length, 6)
})

test('a parked redirect shell cannot qualify as an authoritative empty hiring inventory', async () => {
  let calls = 0
  await assert.rejects(createAlphavectorScraper().run({ fetchImpl: async () => {
    calls++
    return new Response('<!doctype html><html><head><script>window.onload=function(){window.location.href="/lander"}</script></head><body></body></html>')
  } }), /publisher identity/)
  assert.equal(calls, 1)
})

test('an unreachable employer does not become empty or trigger guessed career-route probes', async () => {
  let calls = 0
  const failure = new TypeError('fetch failed', { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } })
  await assert.rejects(createAlphavectorScraper().run({ fetchImpl: async () => { calls++; throw failure } }), error => error === failure)
  assert.equal(calls, 1)
})
