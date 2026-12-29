import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'

const readFixture = date => JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-corporate-' + date + '.json.gz', import.meta.url))))
const packets = readFixture('20261226')
const latest = readFixture('20261228')
const portal = 'https://cloud.myadrenalin.com/CandidateMAX/'
const stopAtPortal = Error('portal acquisition is outside the corporate publisher regression')

async function replay(change = (_, body) => body, selected = packets) {
  const requests = []
  let failure
  try {
    await run({ requestIntervalMs: 0, fetchImpl: async (url, init) => {
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      const packet = selected[requests.push(url) - 1]
      if (url === portal && !packet) throw stopAtPortal
      assert.equal(url, packet.url)
      const original = Buffer.from(packet.bodyBase64, 'base64')
      assert.equal(original.length, packet.bytes)
      assert.equal(createHash('sha256').update(original).digest('hex'), packet.sha256)
      const response = new Response(change(packet, original.toString('utf8')), { status: packet.status, headers: packet.headers })
      return Object.defineProperty(response, 'url', { value: packet.responseUrl })
    } })
  } catch (error) { failure = error }
  return { requests, failure }
}

for (const [day, cohort] of [['December 26', packets], ['December 28', latest]]) {
  test('Intellect Design Arena reaches the same portal from the genuine ' + day + ' corporate cohort', async () => {
    const { requests } = await replay(undefined, cohort)
    assert.deepEqual(requests, [...cohort.map(packet => packet.url), portal])
  })
}

test('Intellect Design Arena does not mix the two reviewed corporate deployments', async () => {
  const combined = [...latest.slice(0, 3), packets[3]]
  const { requests, failure } = await replay(undefined, combined)
  assert.deepEqual(requests, combined.map(packet => packet.url))
  assert.match(failure.message, /current complete publisher\/client\/config profile changed/)
})

for (const [label, index] of [['home', 1], ['careers', 3]]) {
  test('Intellect Design Arena rejects unreviewed current ' + label + ' content before portal requests', async () => {
    const { requests, failure } = await replay((packet, body) => packet === packets[index] ? body + '\n' : body)
    assert.deepEqual(requests, packets.slice(0, index + 1).map(packet => packet.url))
    assert.match(failure.message, /current complete publisher\/client\/config profile changed/)
  })
}
