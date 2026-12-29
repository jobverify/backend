import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readCurrentTeb } from './currentNative20261117.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-studio-20261228.json.gz', import.meta.url))))
const home = packets[0]
const original = Buffer.from(home.bodyBase64, 'base64').toString('utf8')

test('registered TEB retains the current three-page studio publication with company inventory held', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert(calls.length < packets.length * 2)
    const packet = packets[calls.length % packets.length]
    assert.equal(url, packet.url)
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    calls.push(url)
    return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64, 'base64'), {
      status: packet.status, headers: packet.headers,
    }), 'url', { value: packet.responseUrl })
  })
  const provider = getScraperCatalog().find(value => value.source === 'tebsolutions')
  const jobs = await createCatalogScraper(provider).run()
  assert.deepEqual(calls, [...packets, ...packets].map(packet => packet.url))
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.reviewedCorporateTextClosingReconciled, true)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(audit.protectedContactsDecoded, false)
  assert.equal(audit.applicationInteractions, 0)
  assert.ok(Object.values(audit.nativeOpening).every(page => page.publisherProfile === 'studio'))
})

test('the current TEB title and canonical cannot qualify foreign publisher branding', () => {
  const body = original.replace('aria-label="TEBSolutions home"', 'aria-label="Another studio home"')
  assert.notEqual(body, original)
  assert.throws(() => readCurrentTeb({ url: home.url, body }), /studio publisher branding changed/)
})

test('current TEB must review any new public careers link or structured role', () => {
  const cases = [
    ['<a href="/careers">Careers</a>', /authored hiring declaration requires native acquisition review/],
    ['<script type="application/ld+json">{"@type":"JobPosting","title":"Fixture role"}</script>', /JobPosting requires native vacancy review/],
  ]
  for (const [addition, error] of cases) {
    const body = original.replace('</body>', addition + '</body>')
    assert.notEqual(body, original)
    assert.throws(() => readCurrentTeb({ url: home.url, body }), error)
  }
})
