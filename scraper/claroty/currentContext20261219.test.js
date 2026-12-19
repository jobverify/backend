import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {qualifyCurrentClarotyExecutables as qualify} from './currentExecutables20261219.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-primary-20261219.json.gz', import.meta.url))))
const packets = new Map(fixture.packets.map(packet => [packet.url, packet]))
const listing = 'https://claroty.com/open-positions'
const surfaces = ['https://claroty.com/careers', listing, fixture.packets.find(packet => /^https:\/\/claroty\.com\/open-positions\//.test(packet.url)).url]
const body = packet => Buffer.from(packet.bodyBase64, 'base64').toString()
const policy = '<meta http-equiv="Content-Security-Policy" content="script-src \'none\'">'
for (const url of surfaces) test('Claroty finite original policy context holds added CSP on '+url, () => {
  const original = body(packets.get(url)), changed = original.replace('<head>', '<head>'+policy)
  assert.notEqual(changed, original); assert.equal(qualify(changed, url), false)
})
for (const [label,extra] of [
  ['hidden policy', '<div hidden>'+policy+'</div>'],
  ['duplicate policy attribute', '<meta http-equiv="Content-Security-Policy" HTTP-EQUIV="refresh" content="script-src \'none\'">'],
  ['base context', '<base href="https://foreign.invalid/">'],
  ...['open', 'closed', 'unknown'].map(mode => ['declarative shadow '+mode, '<div><template shadowrootmode="'+mode+'"><img src="/missing-shadow-probe.png" onerror="window.location=\'/other-jobs\'"></template></div>']),
]) test('Claroty registered finite current document context holds '+label, async t => {
  const original = body(packets.get(listing)), changed = original.replace('</body>', extra+'</body>')
  assert.notEqual(changed, original); assert.equal(qualify(changed, listing), false)
  let reads = 0
  t.mock.method(globalThis, 'fetch', async url => {
    reads++; const packet = packets.get(url); assert.ok(packet, 'Only genuine retained request URLs')
    return Object.defineProperty(new Response(url === listing ? changed : Buffer.from(packet.bodyBase64, 'base64'), {status:packet.status, headers:packet.headers}), 'url', {value:packet.finalUrl})
  })
  await assert.rejects(run({now:()=>fixture.capturedAt}), /executable|declaration|base|Duplicate native meta attribute/); assert.equal(reads, 2)
})
test('Claroty ordinary inert template retains inert CSP and shadow spellings', async t => {
  const original = body(packets.get(listing)), changed = original.replace('</body>', '<template>'+policy+'<div><template shadowrootmode="open"><img onerror="void 0"></template></div></template></body>')
  assert.equal(qualify(changed, listing), true)
  let reads = 0
  t.mock.method(globalThis, 'fetch', async url => {
    reads++; const packet = packets.get(url); assert.ok(packet)
    return Object.defineProperty(new Response(url === listing ? changed : Buffer.from(packet.bodyBase64, 'base64'), {status:packet.status, headers:packet.headers}), 'url', {value:packet.finalUrl})
  })
  const jobs = await run({now:()=>fixture.capturedAt})
  assert.equal(reads, 182); assert.equal(jobs[Symbol.for('jobverify.official-ats-discovery')].nativeInventory.fullContentRoles, 42)
})
