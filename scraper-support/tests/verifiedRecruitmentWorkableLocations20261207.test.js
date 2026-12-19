import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createVerifiedRecruitmentScraper, RECRUITMENT_OBSERVATIONS} from '../utils/verifiedRecruitment.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../utils/sourceObservationEvidence.js'
import {analyzePublishableJobs} from '../utils/publishableJobMetrics.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/proarchWorkable20261207.json.gz', import.meta.url))))
const collectionURL = 'https://apply.workable.com/api/v1/widget/accounts/proarch-3'
const detailURL = shortcode => 'https://apply.workable.com/api/v2/accounts/proarch-3/jobs/' + shortcode
const original = new Map(fixture.packets.map(packet => {
  const body = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(body.length, packet.bytes)
  assert.equal(createHash('sha256').update(body).digest('hex'), packet.sha256)
  return [packet.requestedUrl, {packet, body}]
}))
const originalCollection = JSON.parse(original.get(collectionURL).body)
const india = originalCollection.jobs.find(row => row.country === 'India')
const secondIndia = originalCollection.jobs.find(row => row.country === 'India' && row.shortcode !== india.shortcode)
const foreignVersion = row => ({...structuredClone(row), country: 'United States',
  locations: [{country: 'United States', countryCode: 'US', city: null, region: null, hidden: false}]})

async function runControl({rows, changeDetail} = {}) {
  const requests = [], unexpected = []
  const jobs = await createVerifiedRecruitmentScraper(fixture.provider).run({now: () => fixture.sourceClock,
    fetchImpl: async (url, init = {}) => {
      url = String(url)
      requests.push(url)
      const stored = original.get(url)
      if (!stored) { unexpected.push(url); throw Error('No uncaptured publisher request is permitted') }
      assert.equal(init.method || 'GET', 'GET')
      assert.equal(new Headers(init.headers).has('authorization'), false)
      assert.equal(new Headers(init.headers).has('cookie'), false)
      let body = stored.body
      if (rows && url === collectionURL) body = Buffer.from(JSON.stringify({...originalCollection, jobs: structuredClone(rows)}))
      if (changeDetail && url.startsWith('https://apply.workable.com/api/v2/')) {
        const value = JSON.parse(body)
        changeDetail(value)
        body = Buffer.from(JSON.stringify(value))
      }
      return Object.defineProperty(new Response(body, {status: stored.packet.status,
        headers: {'content-type': stored.packet.contentType}}), 'url', {value: stored.packet.url})
    },
  })
  assert.deepEqual(unexpected, [])
  return {jobs, requests, audit: jobs[RECRUITMENT_OBSERVATIONS]}
}

test('genuine current Workable location rows preserve thirteen typed India roles and the coverage hold', async () => {
  const {jobs, requests} = await runControl()
  assert.equal(originalCollection.jobs.length, 29)
  assert.equal(new Set(originalCollection.jobs.map(row => row.shortcode)).size, 22)
  assert.equal(jobs.length, 13)
  assert.ok(jobs.every(job => job.country === 'India' && job.nativeSourceRecord.accountUid === 'e3d9dc59-ae8f-47b0-a284-a669427a8769'))
  assert.equal(requests.filter(url => url.startsWith('https://apply.workable.com/api/v2/')).length, 13)
  assert.equal(analyzePublishableJobs(jobs, {now: new Date(fixture.sourceClock)}).eligibleJobs.length, 8)
  assert.equal(readSourceObservationEvidence(jobs, 'proarch').observedVacancyCount, 22)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

for (const order of ['foreign-first', 'India-first']) {
  test(`controlled multi-country widget role is acquired once with ${order} rows`, async () => {
    const rows = order === 'foreign-first' ? [foreignVersion(india), india] : [india, foreignVersion(india)]
    const {jobs, requests} = await runControl({rows})
    assert.equal(jobs.length, 1)
    assert.equal(jobs[0].nativeSourceRecord.shortcode, india.shortcode)
    assert.equal(jobs[0].country, 'India')
    assert.equal(requests.filter(url => url === detailURL(india.shortcode)).length, 1)
    assert.equal(readSourceObservationEvidence(jobs, 'proarch').observedVacancyCount, 1)
    assert.equal(readInventoryEvidence(jobs).listingComplete, false)
    assert.equal(jobs[0].lifecycleCleanupAllowed, false)
  })
}

for (const order of ['foreign-first', 'unknown-first']) {
  test(`controlled unresolved and foreign location rows still inspect native detail with ${order}`, async () => {
    const unknown = {...structuredClone(india), country: null, locations: []}
    const rows = order === 'foreign-first' ? [foreignVersion(india), unknown] : [unknown, foreignVersion(india)]
    const {jobs, requests} = await runControl({rows})
    assert.equal(jobs.length, 1)
    assert.equal(jobs[0].country, 'India')
    assert.equal(jobs[0].nativeSourceRecord.shortcode, india.shortcode)
    assert.equal(requests.filter(url => url === detailURL(india.shortcode)).length, 1)
  })
}

test('controlled foreign and unresolved locations within one widget row still inspect the native detail', async () => {
  const mixed = foreignVersion(india)
  mixed.locations.push({country: null, countryCode: null, city: null, region: null, hidden: false})
  const {jobs, requests} = await runControl({rows: [mixed, foreignVersion(india)]})
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(requests.filter(url => url === detailURL(india.shortcode)).length, 1)
})

test('controlled repeated India rows do not duplicate jobs or native detail requests', async () => {
  const {jobs, requests} = await runControl({rows: [india, structuredClone(india), structuredClone(india)]})
  assert.equal(jobs.length, 1)
  assert.equal(requests.filter(url => url === detailURL(india.shortcode)).length, 1)
})

test('controlled later contradictory title is detected before a job is emitted', async () => {
  const conflicting = {...structuredClone(india), title: india.title + ' - Different role'}
  const {jobs, audit} = await runControl({rows: [india, conflicting]})
  assert.equal(jobs.length, 0)
  assert.ok(audit.failures.some(row => /Contradictory Workable posting identity/.test(row.message)))
})

test('controlled widget India row cannot override a foreign native detail country', async () => {
  const {jobs} = await runControl({rows: [foreignVersion(india), india], changeDetail: detail => {
    detail.locations = [{country: 'United States', countryCode: 'US', hidden: false}]
    detail.location = detail.locations[0]
  }})
  assert.equal(jobs.length, 0)
})

for (const state of ['hidden-country', 'internal-posting']) {
  test(`controlled grouped locations retain the ${state} native guard`, async () => {
    const {jobs, requests} = await runControl({rows: [foreignVersion(india), india], changeDetail: detail => {
      if (state === 'hidden-country') detail.locations.forEach(location => { location.hidden = true })
      else detail.isInternal = true
    }})
    assert.equal(requests.filter(url => url === detailURL(india.shortcode)).length, 1)
    assert.equal(jobs.length, 0)
  })
}

test('controlled foreign-only rows remain outside native India detail acquisition', async () => {
  const {jobs, requests} = await runControl({rows: [foreignVersion(india), foreignVersion(secondIndia)]})
  assert.equal(jobs.length, 0)
  assert.equal(requests.some(url => url.startsWith('https://apply.workable.com/api/v2/')), false)
  assert.equal(readSourceObservationEvidence(jobs, 'proarch').observedVacancyCount, 2)
})
