import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'

const capture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-apply-anchor-20261228.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(row => row.source === 'coralogix')
const representative = '4A.570'
const emptyQueryDetail = 'F9.575'

function replay({ editRepresentativeURL, editNativeDetailURL } = {}) {
  const requests = []
  const result = createCatalogScraper(provider).run({ now: () => capture.capturedAt, fetchPage: async url => {
    const packet = capture.responses[requests.length]
    requests.push(url)
    assert.ok(packet, 'No read outside the recorded public sequence')
    assert.equal(url, packet.url)
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
    let html = bytes.toString()
    if (editRepresentativeURL && requests.length === 3) {
      const records = JSON.parse(html)
      const row = records.find(record => record.uid === representative)
      row.url_active_page = editRepresentativeURL(row.url_active_page)
      html = JSON.stringify(records)
    }
    if (editNativeDetailURL && new URL(url).pathname.endsWith('/positions/' + emptyQueryDetail)) {
      const record = JSON.parse(html)
      record.url_active_page = editNativeDetailURL(record.url_active_page)
      html = JSON.stringify(record)
    }
    return { status: packet.status, url: packet.responseUrl, headers: packet.headers, html }
  } })
  return { requests, result }
}

test('registered Coralogix reads the same public role document on both passes for a declared local application anchor', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(capture.capturedAt) })
  const { requests, result } = replay()
  const jobs = await result
  const audit = jobs.nativeCollectionEvidence
  const selected = audit.opening.find(row => row.uid === representative)
  const document = selected.url_active_page.replace(/#apply$/, '')
  assert.match(selected.url_active_page, /#apply$/)
  assert.deepEqual(requests.filter(url => url.includes('/careers/co/')), [document, document])
  assert.equal(requests.length, 21)
  assert.equal(audit.opening.length, 54)
  assert.deepEqual(audit.opening, audit.closing)
  assert.equal(audit.failures.length, 10)
  assert.equal(jobs.length, 6)
  assert.match(jobs.find(job => job.jobId === emptyQueryDetail).sourceNativeRecord.url_active_page, /\/\?#apply$/)
  assert.ok(jobs.every(job => job.country === 'India' && job.nativeCriteriaTextComplete === true))
  const assessment = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessment.runnerOutcome.success, true)
  assert.equal(assessment.runnerOutcome.partial, true)
  assert.equal(assessment.inventoryEvidence.listingComplete, false)
  assert.equal(assessment.cleanupOptions.replaceExisting, false)
})

for (const [label, edit] of [
  ['a different fragment', url => url.replace('#apply', '#other')],
  ['an application anchor reassigned to a different posting', url => url.replace('/4A.570/', '/AA.000/')],
  ['a query other than the reviewed navigation flag', url => url.replace('#apply', '?continue=/careers/#apply')],
]) {
  test('Coralogix rejects ' + label + ' before requesting a role document', async () => {
    const { requests, result } = replay({ editRepresentativeURL: edit })
    await assert.rejects(result, /first-party role identity changed/)
    assert.equal(requests.length, 3)
  })
}

test('Coralogix holds a native detail when its empty query separator changes to a real query', async () => {
  const { result } = replay({ editNativeDetailURL: url => url.replace('?#apply', '?redirect=/careers/#apply') })
  const jobs = await result
  assert.equal(jobs.length, 5)
  assert.ok(!jobs.some(job => job.jobId === emptyQueryDetail))
  const held = jobs.nativeCollectionEvidence.failures.filter(row => row.id === emptyQueryDetail)
  assert.equal(held.length, 2)
  assert.ok(held.every(row => /same-ID native detail identity/.test(row.reason)))
})
