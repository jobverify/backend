import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'
const packets = ['redirect', 'challenge'].map(name => JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-' + name + '-20261220.json.gz', import.meta.url)))))
test('Fedora genuine HTTP200 browser-check prefix is a terminal access block retaining full original HTML', async t => {
  const saved = globalThis.fetch, reads = [], html = Buffer.from(packets[1].bodyBase64, 'base64').toString('utf8')
  globalThis.fetch = async (input, init) => {
    const packet = packets[reads.length]; assert(packet, 'No contact read, interstitial program or retry after challenge'); assert.equal(String(input), packet.url)
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit'); reads.push(String(input))
    return Object.defineProperties(new Response(packet.bodyNotRead ? null : html, { status: packet.status, headers: packet.headers }), { url: { value: packet.url }, redirected: { value: false } })
  }
  t.after(() => { globalThis.fetch = saved })
  const provider = getScraperCatalog().find(p => p.source === 'fedorasolutions')
  await assert.rejects(createCatalogScraper(provider).run({ signal: new AbortController().signal }), error => {
    assert.equal(error.accessChallenge, true); assert.equal(error.httpStatus, 200); assert.equal(error.abortRetries, true)
    assert.equal(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
    assert.equal(error.nativeCollectionEvidence.originalDocuments[0].originalHTML, html)
    assert.equal(error.nativeCollectionEvidence.observedRecordCount, 0); assert.equal(error.nativeCollectionEvidence.resumeIntake, null)
    assert.equal(error.nativeCollectionEvidence.sourceScopeComplete, false); assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
    return true
  })
  assert.equal(reads.length, 2)
})
