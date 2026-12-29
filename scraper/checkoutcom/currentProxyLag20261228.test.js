import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { run } from './script.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-proxy-lag-20261228.json.gz', import.meta.url))))
const freshNativeID = '4e879ef4-c47c-4d2d-9c84-a209fa10b69d'
const nativePublication = '2026-12-28T16:37:06.942+00:00'
const proxyLastFetched = '2026-12-28T12:00:00.783Z'
const bodies = packets.map(packet => {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  return bytes.toString('utf8')
})
const originalNative = JSON.parse(bodies[4]).jobs.find(row => row.id === freshNativeID)

function transport(change = (index, body) => body) {
  const requests = []
  const fetchImpl = async (url, init) => {
    const read = requests.push(url) - 1
    const index = read % packets.length
    const packet = packets[index]
    assert.equal(url, packet.url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    return Object.defineProperty(new Response(change(index, bodies[index], read >= packets.length), { status: packet.status, headers: packet.headers }), 'url', { value: packet.responseUrl })
  }
  return { requests, fetchImpl, now: '2026-12-28T17:28:35Z', requestIntervalMs: 0 }
}

test('Checkout.com retains reconciled roles and holds a native posting newer than the publisher proxy', async () => {
  const io = transport()
  const jobs = await run(io)
  assert.equal(io.requests.length, 10)
  assert.equal(jobs.length, 0)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.configuredBoardCurrentIndiaJobs, null)
  assert.equal(audit.configuredBoardClosingQualified, false)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.nativeOpeningInventory.length, 138)
  assert.equal(audit.heldNativeRoles.length, 1)
  for (const phase of audit.observations) {
    assert.equal(phase.rows.length, 137)
    assert.equal(phase.heldNativeRoles.length, 1)
    const [held] = phase.heldNativeRoles
    assert.deepEqual(held.originalRecord, originalNative)
    assert.equal(held.id, freshNativeID)
    assert.equal(held.proxyLastFetched, proxyLastFetched)
    assert.equal(held.nativePublishedAt, nativePublication)
  }
  assert.equal(readSourceObservationEvidence(jobs, 'checkoutcom').observedRecordCount, 138)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.status, 'coverage-gap')
  assert.match(evidence.reason, /publisher-proxy-snapshot-precedes-native-publication/)
})

test('Checkout.com rejects a missing native posting when the proxy snapshot is newer', async () => {
  const io = transport((i, body) => i === 2 ? body.replace(proxyLastFetched, '2026-12-28T17:15:00.000Z') : body)
  await assert.rejects(run(io), /current own\/native proxy membership/)
  assert.equal(io.requests.length, 5)
})

test('Checkout.com still requires the independently observed board identity for the held row', async () => {
  const io = transport((i, body) => i === 3 ? body.replaceAll(freshNativeID, '00000000-0000-4000-8000-000000000001') : body)
  await assert.rejects(run(io), /native brief\/feed membership/)
  assert.equal(io.requests.length, 5)
})

test('Checkout.com discards a cohort when the held native posting changes at closing', async () => {
  const io = transport((i, body, closing) => {
    if (i !== 4 || !closing) return body
    const feed = JSON.parse(body)
    feed.jobs.find(row => row.id === freshNativeID).publishedAt = '2026-12-28T16:45:00.000+00:00'
    return JSON.stringify(feed)
  })
  await assert.rejects(run(io), /closing native held records differ/)
  assert.equal(io.requests.length, 10)
})
