import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { run } from './script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'

// Four original responses from the failed current registered acquisition.
// The controlled abort marks the next native detail boundary, not a vacancy
// or complete-inventory claim from this intentionally partial capture.
const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-onsite-20261218.json.gz', import.meta.url))))
const replay = edit => {
  const controller = new AbortController(), boundary = new Error('Controlled next native detail boundary')
  let reads = 0
  const pending = run({ signal: controller.signal, fetchPage: async url => {
    const packet = fixture.responses[reads++]
    if (!packet) { controller.abort(boundary); throw boundary }
    assert.equal(url, packet.requestedUrl)
    let html = Buffer.from(packet.bodyBase64, 'base64').toString()
    if (url.includes('/careers/co/')) html = html.replace(/(<script type="application\/ld\+json" id="job-ld">)([\s\S]*?)(<\/script>)/,
      (_all, start, raw, end) => { const model = JSON.parse(raw); edit?.(model); return start + JSON.stringify(model) + end })
    return { status: packet.status, url: packet.url, headers: packet.headers, html }
  } })
  return { pending, boundary, reads: () => reads }
}

test('current onsite Coralogix address locality and region match the same native role before detail acquisition', async () => {
  const io = replay()
  await assert.rejects(io.pending, error => error === io.boundary)
  assert.equal(io.reads(), 5)
})

for (const [name, edit] of [
  ['a conflicting locality', model => { model.jobLocation.address.addressLocality = 'Seattle' }],
  ['a conflicting region', model => { model.jobLocation.address.addressRegion = 'Washington' }],
  ['a foreign country', model => { model.jobLocation.address.addressCountry = 'US' }],
  ['an unsupported location field', model => { model.jobLocation.address.additionalLocation = 'United States' }],
  ['a nonstring locality', model => { model.jobLocation.address.addressLocality = ['Gurugram'] }],
]) test('current onsite Coralogix rejects ' + name + ' before any native detail request', async () => {
  const io = replay(edit)
  await assert.rejects(io.pending, /current public employer\/role\/country\/model identity changed/)
  assert.equal(io.reads(), 4)
})

test('registered current Coralogix acquisition preserves eight India roles and holds the five untyped-country locations', async () => {
  const capture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261218.json.gz', import.meta.url))))
  const provider = getScraperCatalog().find(row => row.source === 'coralogix')
  let reads = 0
  const jobs = await createCatalogScraper(provider).run({ now: () => capture.capturedAt, fetchPage: async url => {
    const packet = capture.responses[reads++]
    assert.ok(packet, 'No request outside the captured opening and closing acquisition')
    assert.equal(url, packet.requestedUrl)
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
    return { status: packet.status, url: packet.url, headers: packet.headers, html: bytes.toString() }
  } })
  assert.equal(reads, capture.responses.length)
  assert.equal(jobs.length, 8)
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete === true && job.jobDescription.includes('Requirements')))
  assert.match(jobs.find(job => job.jobId === '4A.570').jobDescription, /3\+ years of hands-on experience/)
  assert.equal(jobs.nativeCollectionEvidence.opening.length, 61)
  assert.deepEqual(jobs.nativeCollectionEvidence.opening, jobs.nativeCollectionEvidence.closing)
  assert.equal(new Set(jobs.nativeCollectionEvidence.failures.map(row => row.id)).size, 5)
  const assessment = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessment.eligibleJobs, 4)
  assert.equal(assessment.runnerOutcome.success, true)
  assert.equal(assessment.runnerOutcome.partial, true)
  assert.equal(assessment.inventoryEvidence.listingComplete, false)
  assert.equal(assessment.cleanupOptions.replaceExisting, false)
})
