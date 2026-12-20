import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { getScraperCatalog } from '../../scraper-support/providers/index.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'

const fixture = name => JSON.parse(gunzipSync(fs.readFileSync(new URL(`./fixtures/current-${name}-20261220.json.gz`, import.meta.url))))
const packets = Object.fromEntries(['careers', 'redirect', 'shell', 'client', 'settings', 'listing', 'detail'].map(name => [name, fixture(name)]))
const body = packet => Buffer.from(packet.bodyBase64 ?? '', 'base64')
const listing = JSON.parse(body(packets.listing)), detail = JSON.parse(body(packets.detail))
const response = (packet, content = body(packet)) => Object.defineProperties(new Response(content, { status: packet.status, headers: packet.headers }), { url: { value: packet.finalURL ?? packet.url }, redirected: { value: false } })
function exchange({ alter, listingPayload, detailPayload } = {}) {
  const reads = [], counts = new Map()
  const payload = listingPayload ?? { ...listing, items: [{ ...listing.items[0], TotalJobsCount: 1, requisitionList: [listing.items[0].requisitionList[0]] }] }
  const fetchImpl = async (url, init) => {
    reads.push({ url, init }); const count = (counts.get(url) ?? 0) + 1; counts.set(url, count)
    const key = Object.keys(packets).find(name => packets[name].url === url)
      ?? (url.startsWith(packets.listing.url + ',offset=') ? 'listing' : url.startsWith(packets.detail.url.split('Id=')[0] + 'Id=') ? 'detail' : null)
    assert.ok(key, 'Unexpected URL: ' + url)
    const packet = { ...packets[key], url, finalURL: url }, override = alter?.({ key, packet, count, reads, init })
    if (override) return override
    return response(packet, key === 'listing' ? JSON.stringify(typeof payload === 'function' ? payload({ url, count }) : payload)
      : key === 'detail' ? JSON.stringify(typeof detailPayload === 'function' ? detailPayload({ url, count }) : detailPayload ?? detail) : body(packet))
  }
  return { reads, fetchImpl }
}

test('current Oracle redirect and public client lead to the declared India query and job detail', async t => {
  const mock = exchange(), old = globalThis.fetch
  globalThis.fetch = mock.fetchImpl; t.after(() => { globalThis.fetch = old })
  const jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  assert.equal(jobs.length, 1); assert.equal(jobs[0].jobId, detail.items[0].Id)
  assert.equal(jobs[0].country, 'India'); assert.equal(jobs[0].sourceScopeComplete, true)
  assert.equal(jobs[0].sourceDetailComplete, true); assert.equal(jobs[0].lifecycleCleanupAllowed, true)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.queryInventoryComplete, true); assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.publisherProgrammesExecuted, false); assert.equal(audit.browserActivationVerified, false)
  assert.equal(audit.closingDelegationMatched, true)
  assert.equal(readSourceObservationEvidence(jobs, 'chaseindia'), null)
  for (const { init } of mock.reads) { assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit') }
})

test('declared offset pagination reconciles all 25 synthetic rows and closing pages', async () => {
  const base = listing.items[0].requisitionList[0], rows = Array.from({ length: 25 }, (_, i) => ({ ...base, Id: String(Number(base.Id) + i) }))
  const mock = exchange({
    listingPayload: ({ url }) => { const offset = Number(url.match(/,offset=(\d+)$/)?.[1] ?? 0); return { ...listing, items: [{ ...listing.items[0], TotalJobsCount: 25, Offset: offset, requisitionList: rows.slice(offset, offset + 24) }] } },
    detailPayload: ({ url }) => ({ ...detail, items: [{ ...detail.items[0], Id: url.match(/Id=%22(\d+)%22/)[1] }] }),
  })
  const jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  assert.equal(jobs.length, 25); assert.equal(new Set(jobs.map(row => row.jobId)).size, 25)
  assert.equal(jobs.nativeCollectionEvidence.queryInventoryComplete, true)
  assert.deepEqual(jobs.nativeCollectionEvidence.listingPages.map(page => [page.offset, page.pass]), [[0, 1], [24, 1], [0, 2], [24, 2]])
  assert.ok(jobs.every(row => row.sourceScopeComplete === true && row.sourceDetailComplete === true && row.lifecycleCleanupAllowed === true))
})

test('changed complete public client is retained and stops before settings or API', async () => {
  const mock = exchange({ alter: ({ key, packet }) => key === 'client' ? response(packet, Buffer.concat([body(packet), Buffer.from('\n// changed client')])) : null })
  await assert.rejects(run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), error => {
    assert.match(error.message, /complete declared Oracle client changed/)
    assert.ok(error.nativeCollectionEvidence.originalDocuments.at(-1).originalText.endsWith('// changed client'))
    return true
  })
  assert.equal(mock.reads.length, 4)
})

test('foreign site settings are retained and cannot authorize an API read', async () => {
  const settings = JSON.parse(body(packets.settings)); settings.app.siteNumber = 'CX_2'
  const mock = exchange({ alter: ({ key, packet }) => key === 'settings' ? response(packet, JSON.stringify(settings)) : null })
  await assert.rejects(run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), error => {
    assert.match(error.message, /settings identity/); assert.equal(JSON.parse(error.nativeCollectionEvidence.originalDocuments.at(-1).originalText).app.siteNumber, 'CX_2'); return true
  })
  assert.equal(mock.reads.length, 5)
})

test('unexpected candidate redirect is terminal and its body is never read', async () => {
  let read = 0, cancel = 0
  const mock = exchange({ alter: ({ key, packet }) => key === 'redirect' ? { status: 301, url: packet.url, headers: new Headers(packet.headers), body: { getReader() { read++; throw Error('unread redirect body') }, cancel() { cancel++; return Promise.resolve() } } } : null })
  await assert.rejects(run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), error => error.httpStatus === 301)
  assert.equal(mock.reads.length, 2); assert.equal(read, 0); assert.equal(cancel, 1)
})

test('denied detail is terminal, unread and never swallowed into continued hydration', async () => {
  let read = 0, cancel = 0
  const mock = exchange({ alter: ({ key, packet }) => key === 'detail' ? { status: 403, url: packet.url, headers: new Headers({ 'content-type': 'text/html' }), body: { getReader() { read++; throw Error('denied body') }, cancel() { cancel++; return Promise.resolve() } } } : null })
  await assert.rejects(run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), error => error.httpStatus === 403 && error.abortRetries === true)
  assert.equal(mock.reads.length, 7); assert.equal(read, 0); assert.equal(cancel, 1)
})

test('a closing listing mutation rejects the inconsistent inventory', async () => {
  const mock = exchange({ alter: ({ key, packet, count }) => key === 'listing' && count === 2 ? response(packet, JSON.stringify({ ...listing, items: [{ ...listing.items[0], TotalJobsCount: 1, requisitionList: [{ ...listing.items[0].requisitionList[0], Title: 'Changed role' }] }] })) : null })
  await assert.rejects(run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 }), /closing inventory changed/)
  assert.equal(mock.reads.length, 8)
})

test('the current page cap retains explicit partial-query evidence', async () => {
  const mock = exchange({ listingPayload: listing, detailPayload: ({ url }) => {
    const row = listing.items[0].requisitionList.find(item => item.Id === url.match(/Id=%22(\d+)%22/)[1])
    return { ...detail, items: [{ ...detail.items[0], Id: row.Id, Title: row.Title, PrimaryLocation: row.PrimaryLocation, PrimaryLocationCountry: row.PrimaryLocationCountry, secondaryLocations: row.secondaryLocations }] }
  } })
  const jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0, maxPages: 1 })
  assert.equal(jobs.length, 24); assert.equal(jobs.nativeCollectionEvidence.queryInventoryComplete, false)
  assert.equal(jobs.nativeCollectionEvidence.queryReportedTotal, 255)
  assert.equal(jobs.nativeCollectionEvidence.listingPages.length, 1)
})

test('empty current query remains an observed query and never company-zero', async () => {
  const mock = exchange({ listingPayload: { ...listing, items: [{ ...listing.items[0], TotalJobsCount: 0, requisitionList: [] }] } })
  const jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  assert.equal(jobs.length, 0); assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.queryReportedTotal, 0)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
  assert.equal(readSourceObservationEvidence(jobs, 'chaseindia')?.observedVacancyCount, 0)
})

test('pre-aborted opaque caller stops option getters and all HTTP', async () => {
  const controller = new AbortController(), reason = Object.freeze({ cancelled: true }); controller.abort(reason)
  let getters = 0
  await assert.rejects(run({ signal: controller.signal, get sourceTimeoutMs() { getters++; return 600000 } }), error => error === reason)
  assert.equal(getters, 0)
})

test('source budget includes time spent reading initial options', async () => {
  let requests = 0, later = 0
  const start = () => performance.now()
  const options = { sourceTimeoutMs: 1, get requestTimeoutMs() { const began = start(); while (start() - began < 5) { /* Deliberately spend the source budget inside the option getter. */ } return 100 }, get requestIntervalMs() { later++; return 0 }, fetchImpl() { requests++; throw Error('should not read') } }
  await assert.rejects(run(options), error => error.name === 'TimeoutError')
  assert.equal(requests, 0); assert.equal(later, 0)
})

test('complete configured India query retains the native inventory and successful runner outcome', async () => {
  const mock = exchange(), jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'complete-inventory'); assert.equal(inventory.listingComplete, true)
  assert.equal(inventory.surface, packets.listing.url); assert.equal(inventory.reportedTotal, 1)
  assert.equal(inventory.indiaFacetCount, 1); assert.equal(inventory.pagesFetched, 2)
  assert.equal(jobs[0].sourceDetailFailureKind, undefined)
  const result = assessSoftFailureAcquisition(getScraperCatalog().find(row => row.source === 'chaseindia'), jobs)
  assert.equal(result.runnerOutcome.success, true); assert.notEqual(result.runnerOutcome.partial, true)
  assert.deepEqual(result.cleanupOptions, {})
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.browserActivationVerified, false)
})

test('missing native detail content keeps cleanup held without downgrading the reconciled listing', async () => {
  const mock = exchange({ detailPayload: { ...detail, items: [{ ...detail.items[0], ExternalDescriptionStr: '', ExternalResponsibilitiesStr: '', ExternalQualificationsStr: '' }] } })
  const jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(jobs[0].sourceScopeComplete, true); assert.equal(jobs[0].sourceListingComplete, true)
  assert.equal(jobs[0].sourceDetailComplete, false); assert.equal(jobs[0].sourceDetailFailureKind, 'missing-content')
  assert.equal(jobs[0].lifecycleCleanupAllowed, false); assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
  const result = assessSoftFailureAcquisition(getScraperCatalog().find(row => row.source === 'chaseindia'), jobs)
  assert.equal(result.runnerOutcome.partial, true); assert.deepEqual(result.cleanupOptions, { replaceExisting: false })
})

test('a job cap preserves complete selected detail but cannot authorize inventory cleanup', async () => {
  const first = listing.items[0].requisitionList[0]
  const mock = exchange({ listingPayload: { ...listing, items: [{ ...listing.items[0], TotalJobsCount: 2, requisitionList: [first, { ...first, Id: String(Number(first.Id) + 1) }] }] } })
  const jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0, maxJobs: 1 })
  assert.equal(jobs.length, 1); assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].sourceScopeComplete, false); assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false); assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
  assert.equal(readSourceObservationEvidence(jobs, 'chaseindia').observedVacancyCount, 2)
})

test('unresolved secondary detail country retains a real detail failure and cleanup hold', async () => {
  const mock = exchange({ detailPayload: { ...detail, items: [{ ...detail.items[0], secondaryLocations: [{ Name: 'Unspecified worksite' }] }] } })
  const jobs = await run({ fetchImpl: mock.fetchImpl, requestIntervalMs: 0 })
  assert.equal(jobs[0].sourceListingComplete, true); assert.equal(jobs[0].sourceDetailComplete, false)
  assert.equal(jobs[0].sourceDetailFailureKind, 'native-location-scope-unresolved')
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
})

export { packets, body, response, listing, detail, exchange }
