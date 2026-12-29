import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-parent-handoff-20261228.json.gz', import.meta.url))))
const expectedURLs = packets.map(packet => packet.url)
const bodies = packets.map(packet => {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  return bytes.toString('utf8')
})
function transport(change = (_, packet) => packet) {
  const requests = []
  const fetchImpl = async (url, init) => {
    const index = (requests.push(url) - 1) % packets.length
    const original = packets[index]
    assert.equal(url, original.url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    const packet = change(index, { ...original, headers: { ...original.headers }, body: bodies[index] })
    return Object.defineProperty(new Response(packet.body, { status: packet.status, headers: packet.headers }), 'url', { value: packet.responseUrl })
  }
  return { requests, fetchImpl }
}

test('Turso pairs the current corporate pages and observes only the exact parent terms redirect', async () => {
  const io = transport()
  const jobs = await run(io)
  assert.deepEqual(io.requests, [...expectedURLs, ...expectedURLs])
  assert.equal(jobs.length, 0)
  const audit = jobs.nativeCollectionEvidence
  for (const phase of [audit.nativeOpening, audit.nativeClosing]) {
    assert.equal(phase.terms.status, 307)
    assert.equal(phase.terms.location, 'https://supabase.com/terms')
    assert.equal(phase.terms.followed, false)
    assert.equal(phase.about.title, 'About Us')
  }
  assert.equal(audit.parentCompanyJobsAreTargetJobs, false)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Turso refuses a different redirect from the current own terms URL', async () => {
  const io = transport((i, packet) => i === 1 ? { ...packet, headers: { ...packet.headers, location: 'https://supabase.com/careers' } } : packet)
  await assert.rejects(run(io), /307|Terms handoff/)
  assert.deepEqual(io.requests, expectedURLs.slice(0, 2))
})

test('Turso keeps a newly published hiring link unresolved', async () => {
  const io = transport((i, packet) => i === 0 ? { ...packet, body: packet.body.replace('</body>', '<a href="/jobs/engineer">Apply now</a></body>') } : packet)
  await assert.rejects(run(io), /hiring declaration/)
  assert.deepEqual(io.requests, expectedURLs.slice(0, 1))
})
