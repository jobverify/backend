import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readCurrentListing } from './currentPublication20261120.js'
import { run } from './script.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-india-empty-20261226.json.gz', import.meta.url))))
const bodies = packets.map(packet => {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  return bytes.toString('utf8')
})
const listing = packets.at(-1).url, html = bodies.at(-1)

test('genuine Heineken India-filtered empty listing retains coverage uncertainty and requires no role reads', async () => {
  const requests = []
  const jobs = await run({ requestIntervalMs: 0, fetchImpl: async (url, init) => {
    const index = (requests.push(url) - 1) % packets.length
    const packet = packets[index]
    assert.equal(url, packet.url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    return Object.defineProperty(new Response(bodies[index], { status: packet.status, headers: packet.headers }), 'url', { value: packet.responseUrl })
  } })
  assert.deepEqual(requests, [...packets, ...packets].map(packet => packet.url))
  const audit = jobs.nativeCollectionEvidence
  assert.equal(jobs.length, 0)
  assert.equal(audit.openingNativeRecords.length, 0)
  assert.equal(audit.closingNativeRecords.length, 0)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.sourceScopeComplete, false)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

for (const [label, mutate] of [
  ['no original empty marker', page => page.replace('No jobs found', 'Loading jobs')],
  ['inactive marker', page => page.replace('class="no-results-message"', 'class="no-results-message" hidden')],
  ['missing selected native country', page => page.replaceAll('value="IN" selected="selected"', 'value="IN"')],
  ['competing continuation', page => page.replace('</body>', `<a href="${listing}&page=1">Show more</a></body>`)],
]) {
  test('Heineken rejects zero-row listing with ' + label, () => {
    const changed = mutate(html)
    assert.notEqual(changed, html)
    assert.throws(() => readCurrentListing(changed, listing), /Native row accounting unavailable/)
  })
}
