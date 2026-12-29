import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {parseNativeDetail, parseNativeListing} from './native.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-prefix-20261221.json.gz', import.meta.url))))
const home = 'https://www.progress.com/company/careers'
const listing = home + '/open-positions'
const india = fixture.selectedRows.find(row => row.jobId === 'oJw5AfwE')
const foreign = fixture.selectedRows.find(row => row.jobId === 'ooFWAfwj')
const packets = new Map(fixture.packets.map(packet => [packet.requestedURL, packet]))
const finalPacket = row => fixture.packets.find(packet => packet.status === 200 && packet.authority?.initial === row.detailUrl)
const body = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
const indiaPacket = finalPacket(india), foreignPacket = finalPacket(foreign)
const unchangedIndia = fixture.healthyDetails.find(item => item.row.jobId === india.jobId).job
const now = () => '2026-12-21T00:58:02.000Z'

async function withFixture(operation, {healthyOnly = false, changeBody, beforeFetch} = {}) {
  const original = globalThis.fetch, calls = []
  let active = 0, peak = 0
  globalThis.fetch = async (url, options) => {
    url = String(url)
    calls.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.cache, 'no-store')
    if (beforeFetch) await beforeFetch(url, options)
    const packet = packets.get(url)
    assert(packet, 'Uncaptured test read ' + url)
    active++; peak = Math.max(peak, active)
    await new Promise(resolve => setImmediate(resolve))
    active--
    let html = url === listing ? (healthyOnly ? fixture.healthyProjectedListing : fixture.projectedListing) : body(packet)
    if (changeBody) html = changeBody(url, html)
    const response = new Response(html, {status: packet.status, headers: packet.headers})
    Object.defineProperty(response, 'url', {value: url})
    return response
  }
  try { return await operation({calls, peak: () => peak}) }
  finally { globalThis.fetch = original }
}

function changeSchema(html, update) {
  let changed = 0
  const result = html.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g, (whole, open, raw, close) => {
    const data = JSON.parse(raw)
    if (data['@type'] !== 'JobPosting') return whole
    update(data); changed++
    return open + JSON.stringify(data) + close
  })
  assert.equal(changed, 1)
  assert.notEqual(result, html)
  return result
}
const alterIndia = change => (url, html) => url === indiaPacket.requestedURL ? change(html) : html

test('Progress genuine prefix preserves all 20 original bytes and labels its nine-row listing projection', () => {
  assert.equal(fixture.packets.length, 20)
  for (const packet of fixture.packets) {
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.bodySHA256)
  }
  assert.equal(parseNativeListing(body(packets.get(listing))).records.length, 30)
  assert.equal(parseNativeListing(fixture.projectedListing).records.length, 9)
  assert.equal(parseNativeListing(fixture.projectedListing).indiaCount, 1)
  assert.throws(() => parseNativeDetail(body(foreignPacket), foreign), /detail country contradicts listing/)
  assert.deepEqual(parseNativeDetail(body(indiaPacket), india), unchangedIndia)
})

test('Progress keeps genuine healthy India criteria while auditing the independent American Fork location hold', async () => {
  let audit
  await withFixture(async ({peak}) => {
    const jobs = await run({now, onAudit: value => { audit = value }})
    assert.equal(peak(), 4, 'Actual source still owns its four-role batching in this controlled offline input')
    assert.equal(jobs.length, 1)
    for (const key of ['title','jobId','country','city','location','locations','department','remoteStatus','jobDescription','sourceDescription','postingDate','closingDate','sourceDetailComplete'])
      assert.deepEqual(jobs[0][key], unchangedIndia[key], key)
    assert.equal(jobs[0].requisitionId, null)
    assert.equal(jobs[0].sourceNativePostingId, india.jobId)
    assert.equal(jobs[0].sourceListingComplete, false)
    assert.equal(audit.records.length, 8)
    assert.equal(audit.individualDetailHolds.length, 1)
    const hold = audit.individualDetailHolds[0]
    assert.equal(hold.jobId, foreign.jobId)
    assert.equal(hold.country, null)
    assert.equal(hold.nativeListingCountry, 'United States')
    assert.equal(hold.sourceDetailComplete, false)
    assert.equal(hold.sourceCountryVerified, false)
    assert.deepEqual(hold.nativeListing, foreign)
    assert.equal(hold.nativeDetailHTML, body(foreignPacket))
    assert.match(hold.reason, /detail country contradicts listing/)
    assert.equal(audit.observedRecordCount, 9)
    assert.equal(audit.lifecycleCleanupAllowed, false)
    assert.equal(audit.sourceScopeComplete, false)
    assert.equal(audit.companyGlobalTotal, null)
    assert.equal(audit.companyIndiaTotal, null)
    assert.equal(readInventoryEvidence(jobs).listingComplete, false)
    assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
    assert.equal(readSourceObservationEvidence(jobs, 'progresssoftware').observedRecordCount, 9)
    assert.deepEqual(jobs.nativeCollectionEvidence.individualDetailHolds, audit.individualDetailHolds)
  })
})

test('Progress unchanged healthy projected siblings retain the existing result and incomplete-scope flags', async () => {
  let audit
  await withFixture(async () => {
    const jobs = await run({now, onAudit: value => { audit = value }})
    assert.equal(jobs.length, 1)
    assert.equal(jobs[0].jobDescription, unchangedIndia.jobDescription)
    assert.equal(audit.records.length, 8)
    assert.deepEqual(audit.individualDetailHolds ?? [], [])
    assert.equal(readInventoryEvidence(jobs).listingComplete, false)
    assert.equal(audit.companyGlobalTotal, null)
    assert.equal(audit.companyIndiaTotal, null)
  }, {healthyOnly: true})
})

const semanticChanges = [
  ['explicit visible foreign country', html => {
    const changed = html.replace('<span>Hyderabad,</span><br />India', '<span>Hyderabad,</span><br />United States')
    assert.notEqual(changed, html); return changed
  }, /detail country contradicts listing/],
  ['unknown visible country', html => {
    const changed = html.replace('<span>Hyderabad,</span><br />India', '<span>Hyderabad,</span><br />Unknownland')
    assert.notEqual(changed, html); return changed
  }, /detail country contradicts listing/],
  ['structured foreign country', html => changeSchema(html, schema => { schema.jobLocation.address.addressCountry = 'United States' }), /schema geography contradicts/],
  ['independent employer identity drift', html => changeSchema(html, schema => { schema.hiringOrganization.name = 'Unrelated employer' }), /identity mismatch/],
  ['additional structured mandatory criterion', html => changeSchema(html, schema => { schema.description += ' A current professional license is mandatory.' }), /source description mismatch/],
]
for (const [name, change, message] of semanticChanges) test(`Progress retains ${name} as a detail hold without mapping it to India`, async () => {
  const changed = change(body(indiaPacket))
  assert.throws(() => parseNativeDetail(changed, india), message)
  let audit
  await withFixture(async () => {
    const jobs = await run({now, onAudit: value => { audit = value }})
    assert.equal(jobs.length, 0)
    assert.equal(audit.records.length, 7)
    assert.equal(audit.individualDetailHolds.length, 2)
    const hold = audit.individualDetailHolds.find(value => value.jobId === india.jobId)
    assert(hold)
    assert.equal(hold.country, null)
    assert.equal(hold.nativeListingCountry, 'India')
    assert.equal(hold.sourceCountryVerified, false)
    assert.equal(hold.sourceDetailComplete, false)
    assert.equal(hold.nativeDetailHTML, changed)
    assert.match(hold.reason, message)
    assert.equal(readInventoryEvidence(jobs).listingComplete, false)
    assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
    assert.equal(readSourceObservationEvidence(jobs, 'progresssoftware').observedRecordCount, 9)
    assert.equal(audit.companyIndiaTotal, null)
  }, {changeBody: alterIndia(() => changed)})
})

test('Progress detail transport failure is still terminal even if its text resembles a native contract error', async () => {
  const failure = Error('Progress Software native inventory: detail country contradicts listing')
  let auditCalled = false
  await withFixture(async () => {
    await assert.rejects(run({now, onAudit: () => { auditCalled = true }}), error => error === failure)
    assert.equal(auditCalled, false)
  }, {beforeFetch: async url => { if (url === india.detailUrl) throw failure }})
})

for (const status of [403, 429]) test(`Progress HTTP ${status} remains terminal before any role parsing`, async () => {
  const original = globalThis.fetch
  let calls = 0, auditCalled = false
  globalThis.fetch = async url => {
    calls++; assert.equal(url, home)
    const response = new Response('Access denied', {status, headers: {'Content-Type': 'text/html'}})
    Object.defineProperty(response, 'url', {value: home})
    return response
  }
  try {
    await assert.rejects(run({now, onAudit: () => { auditCalled = true }}), error => error.status === status && error.abortRetries === true)
    assert.equal(calls, 1)
    assert.equal(auditCalled, false)
  } finally { globalThis.fetch = original }
})

test('Progress caller cancellation remains terminal and cannot become an individual hold', async () => {
  const caller = new AbortController(), reason = Error('caller stopped Progress')
  await withFixture(async () => {
    await assert.rejects(run({now, signal: caller.signal}), error => error === reason)
  }, {beforeFetch: async () => { caller.abort(reason); throw reason }})
})

test('Progress invalid global native listing still rejects instead of claiming an empty inventory', async () => {
  await withFixture(async () => {
    await assert.rejects(run({now}), /native country facet|native country counts|native listing\/card\/facet/)
  }, {changeBody: (url, html) => url === listing ? html.replace('data-country-name="India"', 'data-country-name="United States"') : html})
})

test('Progress audit callback failure remains terminal after a wholly healthy projection', async () => {
  const failure = Error('Audit sink failed')
  await withFixture(async () => {
    await assert.rejects(run({now, onAudit: () => { throw failure }}), error => error === failure)
  }, {healthyOnly: true})
})
