import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-prefix-20261221.json.gz', import.meta.url))))
const packets = new Map(fixture.packets.map(packet => [packet.url, packet]))
const body = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
const healthyNativeURL = 'https://finzly.com/wp-json/wp/v2/pages/8189'
const conflictNativeURL = 'https://finzly.com/wp-json/wp/v2/pages/12322'
const collection = 'https://finzly.com/wp-json/wp/v2/pages?parent=7713&per_page=100'
const held = jobs => jobs.nativeCollectionEvidence?.individualRoleHolds ?? []
const replace = (text, from, to) => { assert(text.includes(from)); return text.replace(from, to) }
const jsonChange = (text, change) => { const data = JSON.parse(text); change(data); return JSON.stringify(data) }

async function replay({healthyOnly = false, change, beforeRead, signal} = {}) {
  const calls = [], counts = new Map()
  const jobs = await run({now: () => fixture.now, signal, fetchPage: async (url, options) => {
    calls.push(url); counts.set(url, (counts.get(url) ?? 0) + 1)
    assert.equal(options.method, 'GET'); assert(options.signal)
    if (beforeRead) await beforeRead(url, options)
    const packet = packets.get(url); assert(packet, 'Uncaptured controlled read ' + url)
    const response = {status: packet.status, url: packet.responseURL, contentType: packet.headers['content-type'],
      wpTotal: packet.headers['x-wp-total'], wpTotalPages: packet.headers['x-wp-totalpages'],
      body: url === fixture.boardURL ? (healthyOnly ? fixture.healthyProjectedBoard : fixture.projectedBoard) : body(packet)}
    return change ? change(url, response, counts.get(url)) ?? response : response
  }})
  return {jobs, calls}
}

test('Finzly genuine prefix preserves all 17 response bodies and the actual three-way title contradiction', () => {
  assert.equal(fixture.packets.length, 17)
  for (const packet of fixture.packets) {
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  }
  assert.equal(JSON.parse(body(packets.get(conflictNativeURL))).title.rendered, 'DevOps Engineer (char)')
  assert.match(body(packets.get(fixture.conflictURL)), /<h1\b[^>]*>\s*Senior DevOps Engineer\s*<\/h1>/)
  assert.match(fixture.projectedBoard, /DevOps Engineer/)
  assert.match(fixture.provenance.projection, /controlled input/)
})

test('Finzly retains a healthy India sibling while preserving the real contradictory role as an unverified hold', async () => {
  const {jobs} = await replay()
  assert.deepEqual(jobs, [{...fixture.unchangedHealthyJob, sourceAdvertisedRoleCount: 2}])
  assert.equal(held(jobs).length, 1)
  const hold = held(jobs)[0]
  assert.equal(hold.sourceUrl, fixture.conflictURL); assert.equal(hold.country, null)
  assert.equal(hold.sourceCountryVerified, false); assert.equal(hold.sourceDetailComplete, false)
  assert.equal(hold.nativeListing.title, 'DevOps Engineer'); assert.equal(hold.nativeListing.location, 'Charlotte, NC')
  assert.equal(hold.nativeDetailHTML, body(packets.get(fixture.conflictURL)))
  assert.deepEqual(hold.nativePage, JSON.parse(body(packets.get(conflictNativeURL))))
  assert.match(hold.reason, /role, page, parent, title or employer identity conflicts/)
  assert.equal(readSourceObservationEvidence(jobs, 'finzly').observedRecordCount, 2)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete, false)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.notEqual(readInventoryEvidence(jobs).lifecycleCleanupAllowed, true)
})

test('Finzly unchanged healthy projection retains every original job and criteria field', async () => {
  const {jobs} = await replay({healthyOnly: true})
  assert.deepEqual(jobs, [fixture.unchangedHealthyJob])
  assert.deepEqual(held(jobs), [])
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.notEqual(readInventoryEvidence(jobs).lifecycleCleanupAllowed, true)
})

for (const [name, url, change] of [
  ['role employer conflict', fixture.healthyURL, text => replace(text, 'content="Finzly, Inc."', 'content="Other Employer"')],
  ['native parent conflict', healthyNativeURL, text => jsonChange(text, data => { data.parent = 7714 })],
  ['missing visible role heading', fixture.healthyURL, text => replace(text, '</h1>', '</h2>').replace(/<h1\b/, '<h2')],
]) test('Finzly holds ' + name + ' without relabeling either role as India', async () => {
  const {jobs} = await replay({change: (current, response) => current === url ? {...response, body: change(response.body)} : response})
  assert.equal(jobs.length, 0); assert.equal(held(jobs).length, 2)
  assert(held(jobs).every(hold => hold.country === null && hold.sourceCountryVerified === false && hold.sourceDetailComplete === false))
  assert.equal(readSourceObservationEvidence(jobs, 'finzly').observedVacancyCount, 2)
  assert.notEqual(readInventoryEvidence(jobs).lifecycleCleanupAllowed, true)
})

for (const country of ['USA', 'Unknownland']) test('Finzly retains explicit native country contradiction ' + country, async () => {
  const {jobs} = await replay({healthyOnly: true, change: (url, response) => url === healthyNativeURL
    ? {...response, body: jsonChange(response.body, data => { data.country = country })} : response})
  assert.equal(jobs.length, 0); assert.match(readInventoryEvidence(jobs).reason, /native-country-scope-conflicts:8189/)
  assert.notEqual(readInventoryEvidence(jobs).lifecycleCleanupAllowed, true)
})

test('Finzly keeps an additional native mandatory criterion unresolved', async () => {
  const {jobs} = await replay({healthyOnly: true, change: (url, response) => url === healthyNativeURL
    ? {...response, body: jsonChange(response.body, data => { data.content.rendered += '[vc_column_text]<h3>Additional requirement</h3><p>A current security clearance is mandatory.</p>[/vc_column_text]' })} : response})
  assert.equal(jobs.length, 0); assert.match(readInventoryEvidence(jobs).reason, /full-native-description-mismatch:8189/)
})

test('Finzly closing card drift still removes the affected healthy job', async () => {
  const {jobs} = await replay({healthyOnly: true, change: (url, response, count) => url === fixture.boardURL && count === 2
    ? {...response, body: replace(response.body, 'Senior Software Engineer', 'Senior Software Engineer Lead')} : response})
  assert.equal(jobs.length, 0); assert.match(readInventoryEvidence(jobs).reason, /closing-native-advertised-inventory-changed/)
})

test('Finzly closing native page-state drift still removes the affected healthy job', async () => {
  const {jobs} = await replay({healthyOnly: true, change: (url, response, count) => url === collection && count === 2
    ? {...response, body: jsonChange(response.body, rows => { rows.find(row => row.id === 8189).title.rendered += ' Lead' })} : response})
  assert.equal(jobs.length, 0); assert.match(readInventoryEvidence(jobs).reason, /closing-native-page-state-changed:8189/)
})

test('Finzly global board employer drift remains fatal', async () => {
  await assert.rejects(replay({healthyOnly: true, change: (url, response) => url === fixture.boardURL
    ? {...response, body: replace(response.body, 'content="Finzly, Inc."', 'content="Other Employer"')} : response}), /native employer brand changed/)
})

test('Finzly caller cancellation remains fatal outside role isolation', async () => {
  const controller = new AbortController(), reason = Error('caller cancelled Finzly')
  await assert.rejects(replay({healthyOnly: true, signal: controller.signal, beforeRead: url => {
    if (url === healthyNativeURL) { controller.abort(reason); throw reason }
  }}), error => error === reason)
})

for (const [name, changed, message] of [
  ['response URL', {url: 'https://finzly.com/unrelated/'}, /native response redirected/],
  ['response MIME', {contentType: 'text/html'}, /native response format changed/],
]) test('Finzly acquisition ' + name + ' failure remains fatal', async () => {
  await assert.rejects(replay({healthyOnly: true, change: (url, response) => url === healthyNativeURL ? {...response, ...changed} : response}), message)
})

test('Finzly existing generic detail-unavailable behavior is not recast as semantic identity evidence', async () => {
  const {jobs} = await replay({healthyOnly: true, beforeRead: url => { if (url === healthyNativeURL) throw Error('socket closed') }})
  assert.equal(jobs.length, 0); assert.deepEqual(held(jobs), [])
  assert.match(readInventoryEvidence(jobs).reason, /native-detail-unavailable/)
  assert.notEqual(readInventoryEvidence(jobs).lifecycleCleanupAllowed, true)
})
