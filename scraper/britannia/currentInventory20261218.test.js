import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-inventory-20261218.json.gz', import.meta.url))))
const profile = JSON.parse(fs.readFileSync(new URL('./currentDeployment20261218.json', import.meta.url)))
const provider = getScraperCatalog().find(value => value.source === 'britannia')
const currentRole = '46e1edb2-976c-4fae-bbc9-8cd3ae50d112'
const byURL = new Map()
for (const packet of fixture.packets) byURL.set(packet.requestedUrl, [...(byURL.get(packet.requestedUrl) || []), packet])

async function replay(change = () => {}) {
  const visits = new Map()
  const jobs = await createCatalogScraper(provider).run({ requestIntervalMs: 0, now: () => fixture.capturedAt, fetchImpl: async (input, init) => {
    const url = String(input), visit = (visits.get(url) || 0) + 1; visits.set(url, visit)
    const group = byURL.get(url); assert.ok(group, 'Uncaptured request: ' + url)
    const original = group[Math.min(visit - 1, group.length - 1)]
    const packet = { body: Buffer.from(original.bodyBase64, 'base64'), status: original.status, headers: original.headers, url: original.responseUrl }
    assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    change(packet, url, visit)
    return Object.defineProperty(new Response(packet.body, { status: packet.status, headers: packet.headers }), 'url', { value: packet.url })
  } })
  return { jobs, visits, evidence: readInventoryEvidence(jobs), audit: jobs.nativeCollectionEvidence }
}

test('December 18 Britannia role pages use their qualified current deployment', async () => {
  const { jobs, evidence, audit, visits } = await replay()
  assert.ok(jobs.some(job => job.jobId === currentRole && job.sourceDetailComplete && job.country === 'India'))
  assert.equal(jobs.length, 7)
  assert.ok(jobs.every(job => job.nativeRoleClosingReconciled))
  assert.equal(audit.observedGlobalRecords, 8)
  assert.equal(evidence.listingComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.ok(audit.reasons.some(reason => reason.includes('991519f1-f817-4703-a6d1-0a72139588f1') && reason.includes('description document/native full criteria conflict')))
  assert.equal(audit.reasons.some(reason => reason.includes('deployment declaration')), false)
  for (const url of Object.keys(profile.rolePrograms)) assert.equal(visits.get(url), 2)
  for (const [url, packets] of byURL) assert.equal(visits.get(url), packets.length)
  assert.equal([...visits.values()].reduce((sum, count) => sum + count, 0), 73)
})

test('December 18 Britannia withholds a role declaring an older mixed deployment', async () => {
  const { jobs, evidence, audit } = await replay((packet, url) => {
    if (url.includes('/job/publicjobs/')) packet.body = Buffer.from(packet.body.toString().replace(profile.path, '/main.76897f3dd09029f5fb5e.chunk.js'))
  })
  assert.equal(jobs.length, 0)
  assert.equal(evidence.listingComplete, false)
  assert.ok(audit.reasons.some(reason => reason.includes('deployment declaration')))
})

test('December 18 Britannia rejects changed closing role-renderer bytes', async () => {
  const program = Object.keys(profile.rolePrograms).find(url => url.includes('/62.'))
  await assert.rejects(replay((packet, url, visit) => {
    if (url === program && visit === 2) packet.body = Buffer.concat([packet.body, Buffer.from('\nchanged')])
  }), /public role program bytes changed/)
})
