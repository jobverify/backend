import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run } from './script.js'
const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-intake-20261219.json.gz', import.meta.url))))
function replay(edit = () => {}) {
  const calls = []
  return { calls, options: { requestIntervalMs: 0, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    const packet = fixture.responses[calls.length]; calls.push(url)
    assert.equal(url, packet?.requestedURL, 'Every opening and closing request has its own actual retained response')
    const value = { ...packet, text: Buffer.from(packet.bodyBase64, 'base64').toString() }
    edit(value, calls.length)
    return Object.defineProperty(new Response(value.text, { status: value.status, headers: value.headers }), 'url', { value: value.responseURL })
  } } }
}
test('current Cuemath referral-link screening remains unknown vacancy inventory after both genuine rounds', async () => {
  const io = replay()
  await assert.rejects(run(io.options), error => {
    assert.equal(error.name, 'CuemathNativeInventoryUnavailableError')
    assert.equal(error.failureKind, 'source_inventory_unavailable')
    assert.equal(error.nativeCollectionEvidence.nativeOpeningModel.wholeClientSHA256, 'dd08bcfa2261d796da33ffb8fd1825bab71e65c802e17091bdd1b1b87eb8aad7')
    assert.equal(error.nativeCollectionEvidence.verifiedEmpty, false)
    assert.equal(error.nativeCollectionEvidence.observedVacancyCount, null)
    assert.equal(error.lifecycleCleanupAllowed, false)
    return true
  })
  assert.equal(io.calls.length, fixture.responses.length)
  assert.equal(io.calls.length, 6)
})
test('an extra current Cuemath screening instruction is still rejected before closing', async () => {
  const io = replay(value => { if (value.requestedURL.endsWith('.js')) value.text += ';window.extraEligibility=true;' })
  await assert.rejects(run(io.options), /whole reviewed current screening program/)
  assert.equal(io.calls.length, 3)
})
test('a closing-only current Cuemath referral program change remains unreviewed', async () => {
  const io = replay((value, count) => { if (count === 6) value.text += ';window.extraEligibility=true;' })
  await assert.rejects(run(io.options), /whole reviewed current screening program/)
  assert.equal(io.calls.length, 6)
})
