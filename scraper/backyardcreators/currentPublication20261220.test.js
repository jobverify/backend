import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'

globalThis.fetch = async () => {throw Error('Offline current tests forbid real network')}
const {run, CAREERS_URL, HOMEPAGE_URL} = await import('./script.js')
const {getScraperCatalog, createCatalogScraper} = await import('../../scraper-support/providers/index.js')
const {readInventoryEvidence} = await import('../../scraper-support/utils/inventoryEvidence.js')
const {readSourceObservationEvidence} = await import('../../scraper-support/utils/sourceObservationEvidence.js')
const {assessSoftFailureAcquisition} = await import('../../scripts/softFailureAssessment20261113.mjs')
const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/discovery-20261220.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(p => p.source === 'backyardcreators')
function replay(t, edit = text => text) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const packet = fixture.packets.find(p => p.request.url === String(url)); assert(packet, 'Only configured and literal corporate documents')
    calls.push({url: String(url), method: init.method, redirect: init.redirect, credentials: init.credentials})
    const text = edit(Buffer.from(packet.bodyBase64, 'base64').toString(), String(url), calls.length)
    return Object.defineProperties(new Response(text, {status: 200, headers: packet.headers}), {url: {value: String(url)}, redirected: {value: false}})
  })
  return calls
}
test('default registered current foreign role is held with normal partial pipeline, never India or company zero', async t => {
  const calls = replay(t), jobs = await createCatalogScraper(provider).run({requestIntervalMs: 0, fetchImpl: (...args) => fetch(...args)})
  assert.deepEqual(calls.map(r => r.url), [CAREERS_URL, HOMEPAGE_URL, CAREERS_URL, HOMEPAGE_URL])
  assert(calls.every(r => r.method === 'GET' && r.redirect === 'manual' && r.credentials === 'omit'))
  assert.equal(jobs.length, 0)
  const audit = jobs.nativeCollectionEvidence, inventory = readInventoryEvidence(jobs)
  assert.equal(audit.nativeObservations.length, 1); assert.equal(audit.nativeObservations[0].nativeWorkplaceCountry, 'Denmark')
  assert.equal(audit.nativeObservations[0].sourceDetailComplete, false)
  assert.equal(audit.companyIndiaTotal, null); assert.equal(audit.companyGlobalTotal, null); assert.equal(audit.sourceScopeComplete, false)
  assert.equal(inventory.status, 'coverage-gap'); assert.equal(inventory.listingComplete, false); assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.equal(inventory.pagesFetched, 4)
  assert.equal(readSourceObservationEvidence(jobs, 'backyardcreators')?.observedRecordCount, 1)
  const assessed = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessed.runnerOutcome.success, false); assert.equal(assessed.runnerOutcome.partial, true); assert.equal(assessed.cleanupOptions.replaceExisting, false)
})
test('actual DEFAULT registered entry keeps current evidence without injected source transport or recovery override', async t => {
  const calls = replay(t), jobs = await createCatalogScraper(provider).run()
  assert.deepEqual(calls.map(r => r.url), [CAREERS_URL, HOMEPAGE_URL, CAREERS_URL, HOMEPAGE_URL])
  assert.equal(jobs.nativeCollectionEvidence.nativeObservations[0].nativeWorkplaceCountry, 'Denmark')
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(assessSoftFailureAcquisition(provider, jobs).cleanupOptions.replaceExisting, false)
})
test('current default title drift cannot silently enter legacy parsing or become empty success', async t => {
  replay(t, (text, url) => url === CAREERS_URL ? text.replace('Careers · Principal Engineer', 'Unreviewed Careers · Principal Engineer') : text)
  await assert.rejects(run({requestIntervalMs: 0, fetchImpl: (...args) => fetch(...args)}), /current|publication|document/i)
})
test('closing current country change is held before returning foreign-only evidence', async t => {
  replay(t, (text, url, index) => url === CAREERS_URL && index === 3 ? text.replace('"addressCountry": "DK"', '"addressCountry": "IN"') : text)
  await assert.rejects(run({requestIntervalMs: 0, fetchImpl: (...args) => fetch(...args)}), /current|publication|document/i)
})
test('partial legacy transport is rejected before callback invocation or native traffic', async () => {
  let calls = 0
  await assert.rejects(run({fetchText: async () => {calls++; return ''}}), /both|pair|legacy/i)
  assert.equal(calls, 0)
})
for (const reason of [null, Object.freeze({caller: 'current-publication'})]) {
  test(`pre-aborted caller retains exact reason ${String(reason)}`, async () => {
    const caller = new AbortController(); caller.abort(reason)
    const result = await run({signal: caller.signal}).then(value => ({value}), error => ({error}))
    assert.equal(result.error, reason)
  })
}
