import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { run } from './script.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-publisher-20261228.json.gz', import.meta.url))))
const bodies = packets.map(packet => {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  return bytes.toString('utf8')
})

function transport(change = (_, html) => html) {
  const requests = []
  const fetchImpl = async (url, init) => {
    const index = requests.push(url) - 1
    const packet = packets[index]
    assert.equal(url, packet.url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    const response = new Response(change(index, bodies[index]), { status: packet.status, headers: packet.headers })
    return Object.defineProperty(response, 'url', { value: packet.responseUrl })
  }
  return { requests, fetchImpl, requestIntervalMs: 0 }
}

test('current registered Kissflow publisher retains both role observations and the original telemetry', async () => {
  const io = transport()
  const jobs = await run(io)
  assert.deepEqual(io.requests, packets.map(packet => packet.url))
  assert.equal(jobs.length, 0)
  const audit = jobs.nativeCollectionEvidence
  assert.deepEqual(audit.heldRecords.map(row => row.title), ['Solution Advisor','Client Director'])
  assert.equal(audit.fullNativeModelClosingEqual, false)
  assert.equal(audit.fullObservedRoleAndContextClosingEqual, true)
  assert.equal(audit.fullBrowserDocumentEquivalent, false)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.deepEqual([...audit.opening.originals,...audit.closing.originals].map(row => row.body), bodies)
  assert.ok(audit.heldRecords.every(row => row.country === null && row.sourceDetailComplete === false))
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

for (const [name, from, to] of [
  ['an unreviewed publisher field', 'portal_id: 20215080', 'portal_id: 20215081'],
  ['an additional stylesheet', '</head>', '<style>body{display:none}</style></head>'],
]) {
  test('the current Kissflow cohort rejects ' + name, async () => {
    const io = transport((index, html) => {
      if (index) return html
      const mutated = html.replace(from, to)
      assert.notEqual(mutated, html)
      return mutated
    })
    await assert.rejects(run(io), /publisher telemetry|current native document|owned publisher telemetry/)
    assert.equal(io.requests.length, 1)
  })
}
