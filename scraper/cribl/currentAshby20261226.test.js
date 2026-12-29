import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-programs-20261226.json.gz', import.meta.url))))
const board = 'https://jobs.ashbyhq.com/cribl'
const stopAtBoard = Error('board acquisition is outside the current program regression')

async function replay(change = (_, body) => body) {
  const requests = []
  let failure
  try {
    await run({ requestIntervalMs: 0, fetchImpl: async (url, init) => {
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      const packet = packets[requests.push(url) - 1]
      if (url === board && !packet) throw stopAtBoard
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

test('registered Cribl source reaches the declared Ashby board with the current connected pair', async () => {
  const { requests } = await replay()
  assert.deepEqual(requests, [...packets.map(packet => packet.url), board])
})

test('a modified current owning Cribl script stops the collector before Ashby', async () => {
  const { requests, failure } = await replay((packet, body) => packet === packets[2] ? body + '\n/* unreviewed */' : body)
  assert.deepEqual(requests, packets.map(packet => packet.url))
  assert.match(failure.message, /complete connected programme bytes changed/)
})

test('a duplicate current owning Cribl declaration holds before script reads', async () => {
  const script = '<script async src="' + new URL(packets[2].url).pathname + '"></script>'
  const { requests, failure } = await replay((packet, body) => packet === packets[0] ? body.replace('</head>', script + '</head>') : body)
  assert.deepEqual(requests, [packets[0].url])
  assert.match(failure.message, /current declared connected programme missing\/inert\/ambiguous/)
})
