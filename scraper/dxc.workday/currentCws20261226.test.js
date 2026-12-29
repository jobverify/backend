import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { runCurrentCws } from './currentCws20261206.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-programs-20261226.json.gz', import.meta.url))))
const api = 'https://jobsapi-internal.m-cloud.io/api/job'
const stopAtQuery = Error('query acquisition is outside the current program regression')

async function replay(change = (_, body) => body) {
  const requests = []
  let failure
  try {
    await runCurrentCws({ requestIntervalMs: 0, fetchImpl: async (url, init) => {
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      const packet = packets[requests.push(url) - 1]
      if (!packet && url.startsWith(api + '?')) throw stopAtQuery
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

test('DXC reads the literal CWS query from the genuine current program pair', async () => {
  const { requests } = await replay()
  assert.deepEqual(requests.slice(0, -1), packets.map(packet => packet.url))
  const query = new URL(requests.at(-1))
  assert.equal(query.origin + query.pathname, api)
  assert.equal(query.searchParams.get('Organization'), '2492')
  assert.equal(query.searchParams.get('callback'), 'CWS.jobs.jobCallback')
  assert.deepEqual(query.searchParams.getAll('facet[]'), ['is_internal:DXCJobs'])
})

test('DXC rejects a modified current search program before querying the board', async () => {
  const { requests, failure } = await replay((packet, body) => packet === packets[3] ? body + '\n/* unreviewed */' : body)
  assert.deepEqual(requests, packets.map(packet => packet.url))
  assert.match(failure.message, /Loaded native CWS query client changed/)
})
