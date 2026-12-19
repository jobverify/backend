import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {createJuspayScraper} from './script.js'
import {readInventoryEvidence, sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-inventory-20261206.json.gz', import.meta.url))))
const urls = fixture.responses.map(row => row.requestedUrl)
const bodies = fixture.responses.map(row => Buffer.from(row.rawBodyBase64, 'base64').toString('utf8'))
async function replay(change = (body) => body) {
  const calls = []
  const jobs = await createJuspayScraper().run({requestIntervalMs:0, fetchText:async url => {
    const index = urls.indexOf(url)
    assert.notEqual(index, -1, 'Only publisher-declared captured URLs may be read')
    calls.push(url)
    return change(bodies[index], index, calls.filter(value => value === url).length)
  }})
  return {jobs, calls}
}

test('current empty native API and India handoff qualify an empty public inventory', async () => {
  const {jobs,calls} = await replay()
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence?.status, 'verified-empty')
  assert.equal(evidence.listingComplete, true)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), false)
  assert.deepEqual(calls, [...urls, ...urls])
  assert.equal(jobs.nativeCollectionEvidence.nativeRecordCount, 0)
  const completion = verifyCurrentRegisteredCompletion(jobs, 'juspay', jobs.nativeCollectionEvidence.observedAt, 0)
  assert.equal(completion.outcome.success, true)
  assert.equal(completion.cleanupQualified, true)
})

test('server-rendered empty state alone never proves native inventory is empty', async () => {
  await assert.rejects(() => replay((body,index) => index === 3 ? '{"allJobs":[{"job_id":"current-opening"}],"summary":{"count":1,"totalCount":1000}}' : body), /nonempty|empty|native/i)
})

test('a malformed or paginated native response cannot qualify zero', async () => {
  for (const payload of [{allJobs:[],summary:{count:1,totalCount:1000}}, {allJobs:[],summary:{count:0,totalCount:1000},next:'page2'}, {allJobs:[],summary:{count:0,totalCount:2000}}]) {
    await assert.rejects(() => replay((body,index) => index === 3 ? JSON.stringify(payload) : body), /inventory|native|count/i)
  }
})

test('closing native inventory change prevents stale zero qualification', async () => {
  await assert.rejects(() => replay((body,index,nth) => index === 3 && nth === 2 ? '{"allJobs":[{"job_id":"new-opening"}],"summary":{"count":1,"totalCount":1000}}' : body), /nonempty|empty|native/i)
})

test('current India careers handoff must lead to the verified public inventory', async () => {
  await assert.rejects(() => replay((body,index) => index === 1 ? body.replaceAll('href="/careers"', 'href="/other-careers"').replaceAll('href="https://juspay.io/careers"', 'href="https://juspay.io/other-careers"') : body), /India|regional|handoff/i)
})

test('a changed client fetch or inactive component cannot authorize zero', async () => {
  await assert.rejects(() => replay((body,index) => index === 2 ? body.replace('limit=1000&isGlobal=true', 'limit=1&isGlobal=true') : body), /renderer|client|contract/i)
  await assert.rejects(() => replay((body,index) => index === 0 ? body.replace('component-url="/_astro/JobListings.', 'component-url="/_astro/OtherListings.') : body), /component|client|publisher/i)
})

test('native access denial stops the source without using the stale server empty state', async () => {
  let calls = 0
  await assert.rejects(() => replay((body,index) => {calls++; if (index === 3) throw Object.assign(Error('HTTP 403'),{status:403}); return body}), /403/)
  assert.equal(calls, 4)
})
