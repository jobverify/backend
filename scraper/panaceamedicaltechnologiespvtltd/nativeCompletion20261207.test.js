import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { run, extractJobDetail, HOMEPAGE_URL, CAREERS_URL } from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-openings-20261207.json.gz', import.meta.url))))
const documents = new Map(fixture.responses.map(row => {
  const bytes = Buffer.from(row.bodyBase64, 'base64')
  assert.equal(bytes.length, row.bytes); assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sha256)
  return [row.requestedUrl, bytes.toString('utf8')]
}))
const urls = fixture.responses.map(row => row.requestedUrl), firstRole = urls[4], secondList = urls[3]
const ids = ['7006', '7003', '6869', '6860', '6795', '6791', '6782', '6777', '50', '48', '46', '44', '27']
async function attempt(change = (_url, _round, html) => html, options = {}) {
  const calls = [], rounds = new Map()
  const jobs = await run({ ...options, now: () => fixture.sourceClock, fetchText: async url => {
    calls.push(url); const round = (rounds.get(url) || 0) + 1; rounds.set(url, round)
    const html = documents.get(url); assert.ok(html, 'Only genuine original document inputs')
    return change(url, round, html)
  } })
  return { jobs, calls }
}
test('all thirteen real postings and both complete native rounds are retained before publishing the configured inventory', async () => {
  const { jobs, calls } = await attempt()
  assert.deepEqual(calls, [...urls, ...urls])
  assert.deepEqual(jobs.map(job => job.jobId), ids)
  assert.equal(jobs[0].location, 'Bangalore-Karnataka'); assert.equal(jobs[0].city, 'Bangalore'); assert.equal(jobs[0].state, 'Karnataka')
  assert.equal(jobs[0].requisitionId, 'PMT-ENG-2026-005')
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete && job.sourceClosingQualified && job.sourceListingComplete))
  assert.ok(jobs.every(job => job.sourceScopeComplete === false && job.lifecycleCleanupAllowed === false))
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.configuredPublicInventoryComplete, true)
  assert.equal(audit.closingFullNativeModelsMatch, true); assert.equal(audit.closingNativeHTMLTextMatches, true)
  assert.equal(audit.nativeResponses.length, 34)
  for (const row of audit.nativeResponses) assert.equal(row.html, documents.get(row.url))
  assert.deepEqual(audit.nativeClosingSummaries, audit.nativeOpeningSummaries)
  assert.deepEqual(audit.nativeClosingDetails, audit.nativeDetails)
  assert.equal(audit.companyGlobalTotal, null); assert.equal(audit.companyIndiaTotal, null)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory'); assert.equal(readInventoryEvidence(jobs).reportedTotal, 13)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
test('benefits and perks are retained as published criteria alongside qualifications', () => {
  const text = 'Published transport benefit for this exact role.'
  // An explicit synthetic section parser control, separate from live evidence.
  const detail = extractJobDetail('<html><head><title>Control role - Panacea Careers</title></head><body>'
    + '<h2>About the Role</h2><p>Role responsibilities belong to this native posting.</p>'
    + '<h2>Qualifications &amp; Requirements</h2><p>Authored technical qualification.</p>'
    + '<h2>Benefits &amp; Perks</h2><p>' + text + '</p><h3>Job Overview</h3></body></html>')
  assert.deepEqual(detail.nativeSections.benefits, [text])
  assert.ok(detail.jobDescription.includes(text))
})
for (const [label, target, before, after] of [
  ['own role reference', firstRole, 'PMT-ENG-2026-005', 'PMT-ENG-2026-006'],
  ['second list role', secondList, 'PCB Layout Engineer', 'Changed native PCB role'],
  ['corporate context', HOMEPAGE_URL, 'All Rights Reserved', 'Different publisher context'],
]) {
  test('a changed closing ' + label + ' cannot retain opening positives', async () => {
    await assert.rejects(attempt((url, round, html) => {
      if (url !== target || round !== 2) return html
      const changed = html.replaceAll(before, after); assert.notEqual(changed, html)
      return changed
    }), /closing/i)
  })
}
test('caller cancellation at closing returns no opening inventory', async () => {
  const controller = new AbortController(), reason = Error('STOP_DURING_CURRENT_CLOSING')
  await assert.rejects(attempt((url, round, html) => {
    if (url === HOMEPAGE_URL && round === 2) controller.abort(reason)
    return html
  }, { signal: controller.signal }), error => error === reason)
})
test('a native zero without a qualified rendered empty-state contract remains held', async () => {
  await assert.rejects(attempt((url, _round, html) => {
    if (url !== CAREERS_URL) return html
    const changed = html.replace('<strong>13</strong> open positions found', '<strong>0</strong> open positions found')
    assert.notEqual(changed, html, 'The control must change the actual published count')
    return changed
  }), /incomplete|count/i)
})
test('the registered native owner does not run generic discovery after an unknown role country', async () => {
  const originalFetch = globalThis.fetch, calls = []
  globalThis.fetch = async url => {
    calls.push(String(url))
    const html = documents.get(String(url)); assert.ok(html, 'No other discovery input may be acquired')
    return Object.defineProperty(new Response(html.replaceAll('Bangalore-Karnataka', 'Bangalore-California'), { headers: { 'content-type': 'text/html' } }), 'url', { value: String(url) })
  }
  try {
    await assert.rejects(createCatalogScraper(getScraperCatalog().find(row => row.source === 'panaceamedicaltechnologiespvtltd')).run(), /unverified India job location scope/)
    assert.deepEqual(calls, urls.slice(0, 5))
  } finally { globalThis.fetch = originalFetch }
})
