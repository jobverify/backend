import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { run } from './script.js'

const capture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-group-20261228.json.gz', import.meta.url))))
const bodies = capture.map(packet => {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  return bytes.toString('utf8')
})

function replay(change = body => body) {
  const requests = []
  const fetchImpl = async (url, init) => {
    const index = requests.push(url) - 1
    const packet = capture[index]
    assert.equal(url, packet?.url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    const body = change(bodies[index])
    const response = new Response(body, { status: packet.status, headers: packet.headers })
    return Object.defineProperty(response, 'url', { value: packet.responseUrl })
  }
  return { requests, fetchImpl }
}

test('current Volkswagen group census accepts exact reviewed non-target employer markets', async () => {
  const transport = replay()
  const jobs = await run(transport)
  assert.deepEqual(transport.requests, capture.map(packet => packet.url))
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.openingClosingMatched, true)
  assert.equal(jobs.nativeCollectionEvidence.globalUniqueJobs, 165)
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
})

for (const [label, from, to] of [
  ['foreign employer names with a contradictory India country', ', IT, 40019', ', IN, 40019'],
  ['foreign employer names with an unknown group channel', '/Lamborghini/job/', '/Unreviewed-Channel/job/'],
  ['the configured employer', 'Automobili Lamborghini S.p.A.', 'Volkswagen Group Digital Solutions [India]'],
]) {
  test('Volkswagen holds ' + label, async () => {
    let modified = 0
    const transport = replay(body => {
      const change = body.replaceAll(from, to)
      if (change !== body) modified++
      return change
    })
    await assert.rejects(run(transport), /Target or unreviewed employer vacancies/)
    assert.ok(modified > 0)
    assert.deepEqual(transport.requests, capture.map(packet => packet.url))
  })
}
