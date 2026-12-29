import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readCurrentRiotPublicInventory, CURRENT_CAREERS_URL} from './currentPublicInventory.js'
import {run} from './script.js'
import {readInventoryEvidence, sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-public-page-20261221.json.gz', import.meta.url))))
const body = fixture.body, ukIDs = ['8488323', '8488329', '8496610']
assert.equal(createHash('sha256').update(body).digest('hex'), fixture.bodySHA256)
assert.equal(fixture.originalNativeRows, 191)
const replace = (html, from, to) => {
  assert(html.includes(from), 'A controlled mutation must alter the saved page')
  return html.replaceAll(from, to)
}
// This deliberately labelled control keeps the genuine page structure while
// replacing the new explicit UK label with an already supported foreign label.
// It is only a guard-control projection and never current acquisition evidence.
const supportedProjection = replace(body, 'London, UK', 'London, USA')
const editModel = (html, mutate) => {
  const pattern = /(<div class="js-job-list-wrapper" data-props=")([^"]*)(")/
  const match = pattern.exec(html)
  assert(match, 'Exact saved native model wrapper')
  const named = {quot: '"', apos: "'", lt: '<', gt: '>', amp: '&'}
  const decode = value => value.replace(/&(#x[0-9a-f]+|#\d+|quot|apos|lt|gt|amp);/gi, (_, entity) => {
    if (entity[0] !== '#') return named[entity.toLowerCase()]
    return String.fromCodePoint(entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1)))
  })
  const model = JSON.parse(decode(match[2])); mutate(model)
  const encoded = JSON.stringify(model).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return html.slice(0, match.index) + match[1] + encoded + match[3] + html.slice(match.index + match[0].length)
}
const paired = async (opening = body, closing = opening, status = 200) => {
  const calls = []
  const jobs = await run({now: () => new Date(fixture.observedAt), requestIntervalMs: 0, fetchImpl: async (url, init) => {
    calls.push(url); assert.equal(url, CURRENT_CAREERS_URL); assert(calls.length <= 2)
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    const response = new Response(calls.length === 1 ? opening : closing, {status, headers: fixture.headers})
    Object.defineProperty(response, 'url', {value: fixture.finalURL})
    return response
  }})
  return {jobs, calls}
}

test('genuine current Riot page retains all 191 foreign roles and the three literal UK identities', () => {
  const records = readCurrentRiotPublicInventory(body)
  assert.equal(records.length, 191)
  const uk = records.filter(row => row.nativeLocations.some(location => location.nativeCountry === 'UK'))
  assert.deepEqual(uk.map(row => row.jobId), ukIDs)
  for (const row of uk) {
    const original = fixture.originalUKRows.find(value => value.url === '/j/' + row.jobId)
    assert.equal(row.title, original.title); assert.equal(row.requisitionId, original.internalId)
    assert.equal(row.sourceUrl, 'https://www.riotgames.com/en/j/' + row.jobId)
    assert.deepEqual(row.nativeLocations, [{label: 'London, UK', nativeCountry: 'UK', countryEvidence: 'explicit-native-office-country-label'}])
  }
  assert(records.some(row => row.nativeLocations.some(location => location.label === 'Singapore' && location.nativeCountry === 'Singapore')))
  assert(records.every(row => row.nativeLocations.every(location => location.nativeCountry && location.nativeCountry !== 'India')))
})

test('controlled repeated genuine page preserves the existing complete zero-India contract', async () => {
  const {jobs, calls} = await paired(), evidence = readInventoryEvidence(jobs)
  assert.deepEqual(calls, [CURRENT_CAREERS_URL, CURRENT_CAREERS_URL]); assert.equal(jobs.length, 0)
  assert.equal(evidence.status, 'complete-inventory'); assert.equal(evidence.reportedTotal, 191)
  assert.equal(evidence.indiaFacetCount, 0); assert.equal(evidence.firstParty, true); assert.equal(evidence.listingComplete, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), false)
  assert.equal(jobs.nativeCollectionEvidence.nativePublicRecordCount, 191)
  assert.equal(jobs.nativeCollectionEvidence.nonIndiaRecords.length, 191)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null); assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
})

test('explicitly projected already-supported foreign country remains a healthy baseline', () => {
  const records = readCurrentRiotPublicInventory(supportedProjection)
  assert.equal(records.length, 191)
  assert.equal(records.filter(row => ukIDs.includes(row.jobId)).every(row => row.nativeLocations[0].nativeCountry === 'USA'), true)
})

test('city-only London cannot establish an explicit country', () => {
  assert.throws(() => readCurrentRiotPublicInventory(replace(body, 'London, UK', 'London')), /native country unresolved: London/)
})

test('unobserved U.K. spelling remains unresolved rather than an automatic alias', () => {
  assert.throws(() => readCurrentRiotPublicInventory(replace(body, 'London, UK', 'London, U.K.')), /native country unresolved: London, U\.K\./)
})

test('compound UK and India country labels remain unresolved', () => {
  assert.throws(() => readCurrentRiotPublicInventory(replace(body, 'London, UK', 'London, UK / India')), /native country unresolved/)
})

test('an explicit India primary office refuses the zero-India path', () => {
  assert.throws(() => readCurrentRiotPublicInventory(replace(body, 'London, UK', 'Mumbai, India')), /India roles require current native detail/)
})

test('an explicit India secondary office remains visible behind a supported foreign primary', () => {
  const changed = editModel(supportedProjection, model => model.jobs[0].additionalOfficeNames.push('Mumbai, India'))
  assert.throws(() => readCurrentRiotPublicInventory(changed), /India roles require current native detail/)
})

test('country support cannot accept another publisher identity', () => {
  assert.throws(() => readCurrentRiotPublicInventory(replace(body, 'Work With Us | Riot Games', 'Work With Us | Another Employer')), /current public careers identity missing/)
})

test('native and rendered office disagreement stays terminal', () => {
  const changed = editModel(body, model => { model.jobs.find(row => row.office === 'London, UK').office = 'London, USA' })
  assert.throws(() => readCurrentRiotPublicInventory(changed), /native visible\/model role identity mismatch/)
})

test('missing active visible rows cannot be supplied by the model alone', () => {
  const changed = replace(body, 'class="job-row__inner js-job-url"', 'class="removed-role"')
  assert.throws(() => readCurrentRiotPublicInventory(changed), /native visible row count mismatch/)
})

test('visible totals must still reconcile with the complete model', () => {
  const changed = replace(body, 'Open Positions: <strong>191</strong>', 'Open Positions: <strong>192</strong>')
  assert.throws(() => readCurrentRiotPublicInventory(changed), /native public total mismatch/)
})

test('a changed closing requisition cannot become a stable complete inventory', async () => {
  const closing = editModel(supportedProjection, model => { model.jobs[0].internalId += '-changed' })
  await assert.rejects(paired(supportedProjection, closing), /native inventory changed during closing read/)
})

test('a first-read access denial cannot become a complete empty result', async () => {
  await assert.rejects(paired(body, body, 403), error => {
    assert.equal(error.publicReadFailure, true); assert.equal(error.status, 403)
    assert.equal(error.recruitmentObservations.requestCount, 0)
    assert.equal(error.recruitmentObservations.sourceScopeComplete, false)
    assert.equal(error.recruitmentObservations.lifecycleCleanupAllowed, false)
    return true
  })
})
