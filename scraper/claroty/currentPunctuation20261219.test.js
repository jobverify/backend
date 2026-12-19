import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {qualifyCurrentClarotyLocation as qualify} from './currentLocation20261219.js'
import {run} from './script.js'

const conflicts = ['London ("UK")', 'London (\u201cU.K.\u201d)', 'Tokyo ("Japan")', 'Tokyo. Japan', 'Tokyo \u2022 Japan', 'Tokyo\nJapan', 'Tokyo\r\nJapan', 'Tokyo \u00b7 Japan', 'Tokyo \u30fb Japan', 'Tokyo {\u2018Japan\u2019}', 'Seattle ("U.S.A.")', 'Dubai [\u201cU.A.E.\u201d]', 'London (\uff02\uff35\uff0e\uff2b\uff0e\uff02)', 'Tokyo-Japan', 'Tokyo\u2010Japan', 'Tokyo\u2011Japan']
for (const written of conflicts) for (const field of ['city', 'state']) test('Claroty written complete foreign component holds '+field+' '+JSON.stringify(written), () => {
  assert.equal(qualify({name:'India', country:'IN', city:'Bengaluru', state:'KA', [field]:written}, 'IN'), false)
})
for (const written of ['Japan Nagar', 'New Zealand Road', 'UK Nagar', 'United States Avenue', 'Japanpur', 'Tokyo Japan Road', 'Bengaluru (India)', 'India\nBengaluru']) test('Claroty punctuation guard preserves ordinary place '+JSON.stringify(written), () => {
  assert.equal(qualify({name:'India', country:'IN', city:written, state:'KA'}, 'IN'), true)
})

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-primary-20261219.json.gz', import.meta.url))))
const packets = new Map(fixture.packets.map(packet => [packet.url, packet]))
for (const city of ['Tokyo ("Japan")', 'London (\u201cU.K.\u201d)']) test('Claroty registered consistent native India cohort holds explicit contradiction '+city, async t => {
  let reads = 0, changed = 0
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    reads++; assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'error'); assert.equal(init.credentials, 'omit')
    const packet = packets.get(url); assert.ok(packet, 'Only genuine retained request URLs')
    let bytes = Buffer.from(packet.bodyBase64, 'base64')
    if (url.includes('/api/v1/comeet/')) {
      const value = JSON.parse(bytes)
      if (url.endsWith('/positions')) { for (const group of value) for (const post of group.positions) post.location = 'India'; changed++ }
      else if (url.endsWith('/locations')) { bytes = Buffer.from(JSON.stringify(['India'])); changed++ }
      else if (/\/positions\/[^/]+$/.test(url)) { Object.assign(value.location, {name:'India', country:'IN', city, state:'KA'}); changed++ }
      if (!url.endsWith('/locations')) bytes = Buffer.from(JSON.stringify(value))
    }
    return Object.defineProperty(new Response(bytes, {status:packet.status, headers:packet.headers}), 'url', {value:packet.finalUrl})
  })
  await assert.rejects(run({now:()=>fixture.capturedAt}), /country\/location geography contradicts/)
  assert.ok(changed > 0); assert.ok(reads < 182, 'Contradictory geography cannot emit a full acquisition')
})
