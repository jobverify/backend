import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

import { createBrokerFetch, startRepairBroker } from '../scripts/lib/scraperRepairBroker.js'

const url = 'https://careers.example.com/jobs'
const packet = (extra = {}) => ({
  request: { method: 'GET', url, body: null, contentType: null },
  response: { status: 200, statusText: 'OK', headers: { 'content-type': 'text/plain' },
    bodyBase64: 'cHVibGljIGZpeHR1cmU=', bodyNull: false, url, redirected: false },
  ...extra,
})

async function fixture(t, packets = [packet()]) {
  const broker = await startRepairBroker({ packets })
  t.after(() => broker.close())
  return { broker, transport: createBrokerFetch({ socketPath: broker.socketPath }) }
}

function protocol(socketPath, body, route = '/fetch', headers = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request({ socketPath, path: route, method: 'POST', agent: false,
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), ...headers } }, (response) => {
      const chunks = []
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString('utf8') }))
    })
    request.on('error', reject)
    request.end(body)
  })
}

test('actual local IPC roundtrip preserves captured binary bytes and response metadata', async (t) => {
  const { broker, transport } = await fixture(t, [packet({ response: {
    status: 429, statusText: 'Slow down', headers: { 'content-type': 'application/octet-stream', 'retry-after': '3' },
    bodyBase64: 'AP+AQQ==', bodyNull: false, url: `${url}?page=2`, redirected: true,
  } })])
  assert.throws(() => broker.assertComplete(), /unused|unconsumed/i)
  const response = await transport.fetch(url)
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [0, 255, 128, 65])
  assert.equal(response.status, 429)
  assert.equal(response.statusText, 'Slow down')
  assert.equal(response.headers.get('retry-after'), '3')
  assert.equal(response.url, `${url}?page=2`)
  assert.equal(response.redirected, true)
  transport.assertComplete()
  broker.assertComplete()
})

test('matches exact POST text, content type, and custom method case through the broker', async (t) => {
  const { broker, transport } = await fixture(t, [packet({ request: {
    method: 'search', url, body: '{"page":2}', contentType: 'application/json',
  } })])
  assert.equal(await (await transport.fetch(url, { method: 'search', body: '{"page":2}',
    headers: { 'content-type': 'application/json', accept: 'application/json' } })).text(), 'public fixture')
  broker.assertComplete()
})

test('candidate-written completion JSON cannot satisfy host packet consumption', async (t) => {
  const { broker } = await fixture(t)
  writeFileSync(path.join(broker.directory, 'transport.json'), '{"complete":true,"error":null,"requests":1}')
  assert.throws(() => broker.assertComplete(), /unused|unconsumed/i)
  const empty = await startRepairBroker({ packets: [] })
  t.after(() => empty.close())
  assert.throws(() => empty.assertComplete(), /packet|proof|empty/i)
})

test('caught mismatches poison host completion even after all recorded packets are consumed', async (t) => {
  const { broker, transport } = await fixture(t)
  await assert.rejects(transport.fetch(`${url}?unexpected=true`), /match|recorded/i)
  await transport.fetch(url)
  assert.throws(() => broker.assertComplete(), /match|failed|replay/i)
})

test('expected recorded network errors may be caught without poisoning a faithful replay', async (t) => {
  const { broker, transport } = await fixture(t, [{
    request: packet().request, error: { name: 'TypeError', message: 'Recorded fetch failed.' },
  }])
  await assert.rejects(transport.fetch(url), { name: 'TypeError', message: 'Recorded fetch failed.' })
  transport.assertComplete()
  broker.assertComplete()
})

test('unknown endpoints, extra protocol fields, credentials, malformed JSON and large bodies poison completion', async (t) => {
  const valid = JSON.stringify({ url, method: 'GET', body: null, contentType: null })
  const cases = [
    { body: valid, route: '/unknown' },
    { body: valid.replace('"body":null', '"headers":{"authorization":"private"},"body":null') },
    { body: valid, headers: { authorization: 'Bearer private' } },
    { body: '{"invalid"' },
    { body: 'x'.repeat(128 * 1024 + 1) },
  ]
  for (const item of cases) {
    await t.test(item.route || item.body.slice(0, 35), async (subtest) => {
      const { broker } = await fixture(subtest)
      const response = await protocol(broker.socketPath, item.body, item.route, item.headers)
      assert.ok(response.status >= 400)
      assert.throws(() => broker.assertComplete(), /failed|protocol|request/i)
    })
  }
})

test('unsupported client input notifies the host after otherwise complete replay', async (t) => {
  for (const init of [
    { headers: { authorization: 'Bearer private' } },
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'x'.repeat(65537) },
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: new Uint8Array([255]) },
  ]) {
    await t.test(init.headers.authorization ? 'credentials' : `body-${typeof init.body}`, async (subtest) => {
      const { broker, transport } = await fixture(subtest)
      await transport.fetch(url)
      await assert.rejects(transport.fetch(url, init))
      assert.throws(() => broker.assertComplete(), /failed|client|protocol/i)
      assert.throws(() => transport.assertComplete(), /failed|client|request/i)
    })
  }
})

test('pending and aborted requests cannot yield complete host evidence', async (t) => {
  const { broker, transport } = await fixture(t)
  await transport.fetch(url)
  const held = http.request({ socketPath: broker.socketPath, path: '/fetch', method: 'POST', agent: false,
    headers: { 'content-type': 'application/json', 'content-length': '1000' } })
  held.on('error', () => {})
  held.flushHeaders()
  held.write('{')
  await new Promise((resolve) => setTimeout(resolve, 30))
  assert.throws(() => broker.assertComplete(), /pending|complete/i)
  held.destroy()
  await new Promise((resolve) => setTimeout(resolve, 30))
  assert.throws(() => broker.assertComplete(), /abort|failed|request/i)
})

test('incomplete connections without HTTP headers also prevent completion', async (t) => {
  const { broker, transport } = await fixture(t)
  await transport.fetch(url)
  const socket = net.createConnection(broker.socketPath)
  socket.on('error', () => {})
  await new Promise((resolve) => socket.once('connect', resolve))
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.throws(() => broker.assertComplete(), /pending|complete/i)
  socket.destroy()
})

test('close removes private socket resources and is safe to repeat', async () => {
  const broker = await startRepairBroker({ packets: [packet()] })
  assert.equal(existsSync(broker.directory), true)
  await broker.close()
  await broker.close()
  assert.equal(existsSync(broker.directory), false)
})
