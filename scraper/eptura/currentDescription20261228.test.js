import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/description-heading-20261228.json.gz', import.meta.url))))
for (const packet of fixture) assert.equal(createHash('sha256').update(packet.body).digest('hex'), packet.retainedSha256)
const source = createCatalogScraper(getScraperCatalog().find(row => row.source === 'eptura'))
const target = 'https://eptura.pinpointhq.com/en/postings/7446d549-8829-4aaa-9a64-539e3dfe2ced'
const title = 'What success looks like'
const acquire = async (change = packet => packet.body) => {
  let current = 0
  const jobs = await source.run({ now: '2026-12-28T18:46:59.000Z', fetchImpl: async (url, init) => {
    const packet = fixture[current++]
    assert.equal(url, packet?.url)
    assert.equal(init.method, 'GET')
    const response = new Response(change(packet), { status: packet.status, headers: { 'content-type': packet.contentType } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } })
  assert.equal(current, fixture.length)
  return jobs
}

test('Eptura retains the complete rendered About You section when structured markup omits its matching subheading', async () => {
  const jobs = await acquire()
  assert.equal(jobs.length, 4)
  const role = jobs.find(job => job.jobId === '630417')
  assert.ok(role && role.country === 'India' && role.applyUrl === target + '/applications/new')
  assert.match(role.sourceDescription, /What success looks like/)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Eptura does not accept the heading omission when the active skills component conflicts', async () => {
  await assert.rejects(acquire(packet => packet.url === target ? packet.body.replaceAll(title, 'Conflicting editorial heading') : packet.body),
    /Native description section changed\/closed/)
})

test('Eptura does not accept omission of authored skills text from the structured section', async () => {
  const phrase = 'Useful agents make it'
  await assert.rejects(acquire(packet => packet.url === target ? packet.body.replace(
    /(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g,
    (whole, open, json, end) => json.includes(phrase) ? open + json.replace(phrase, 'Changed requirements') + end : whole,
  ) : packet.body), /Native description section changed\/closed/)
})
