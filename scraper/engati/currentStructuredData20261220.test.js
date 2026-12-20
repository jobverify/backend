import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { run, HOMEPAGE_URL, CAREERS_URL } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
const packets = ['homepage', 'careers'].map(name => JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-' + name + '-20261220.json.gz', import.meta.url)))))
function transport(schema) {
  return async url => {
    const packet = packets[url === HOMEPAGE_URL ? 0 : 1]
    let html = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
    if (url === CAREERS_URL) html = html.replace('</head>', '<script type="application/ld+json">' + JSON.stringify(schema) + '</script></head>')
    return Object.defineProperty(new Response(html, { headers: packet.headers }), 'url', { value: url })
  }
}
test('Engati unread structured-data contexts cannot authorize an empty board', async () => {
  const schema = { '@context': 'https://example.org/unread-context.jsonld', '@type': 'Position' }
  await assert.rejects(run({ fetchImpl: transport(schema), requestIntervalMs: 0 }), /native.*structured.*context/i)
})
test('Engati a plain prose value JobPosting is not a structured vacancy type', async () => {
  const schema = { '@context': 'https://schema.org', '@type': 'WebPage', description: 'JobPosting' }
  const jobs = await run({ fetchImpl: transport(schema), requestIntervalMs: 0 })
  assert.equal(readInventoryEvidence(jobs)?.status, 'verified-empty')
})
