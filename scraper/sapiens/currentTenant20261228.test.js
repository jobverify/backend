import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import profile from './reviewedNativeData20261115.json' with { type: 'json' }

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-tenant-20261228.json.gz', import.meta.url))))
const bodies = packets.map(packet => {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  return bytes.toString('utf8')
})
const feed = profile.readDescriptors[2].url
const stopAtFeed = Error('feed acquisition is beyond the publisher regression')
function transport(change = body => body) {
  const requests = []
  const fetchImpl = async (url, init) => {
    const index = requests.push(url) - 1
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    if (url === feed) throw stopAtFeed
    const packet = packets[index]
    assert.equal(url, packet?.url)
    const original = bodies[index]
    const response = new Response(index === 1 ? change(original) : original, { status: packet.status, headers: packet.headers })
    return Object.defineProperty(response, 'url', { value: packet.responseUrl })
  }
  return { requests, fetchImpl }
}

test('Sapiens reaches the exact native feed with the genuine current published tenant configuration', async () => {
  const io = transport()
  await assert.rejects(run(io), error => error.cause === stopAtFeed)
  assert.deepEqual(io.requests, [...packets.map(packet => packet.url), feed])
})

for (const [label, mutate] of [
  ['unpublished tenant', payload => { payload.isPublished = false }],
  ['substituted employer', payload => { payload.companyName = 'Other Employer' }],
  ['unreviewed footer control', payload => { payload.sections.at(-1).data.secondary = { url: 'https://example.invalid/jobs' } }],
]) {
  test('Sapiens holds an ' + label + ' before inventory reads', async () => {
    const io = transport(body => {
      const payload = JSON.parse(body)
      mutate(payload)
      return JSON.stringify(payload)
    })
    await assert.rejects(run(io), /Own native tenant\/company publication changed/)
    assert.deepEqual(io.requests, packets.map(packet => packet.url))
  })
}
