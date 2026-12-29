import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREERS_URL, DEPARTMENTS_URL, JOBS_URL } from './currentNative.js'
import { run } from './script.js'

const scriptPath = '/_next/static/chunks/pages/careers-abc123.js'
const scriptUrl = new URL(scriptPath, CAREERS_URL).href
const publisher = `<html><head><title>Jobs & Careers | Blockchain</title>
  <link rel="canonical" href="https://www.blockchain.com/careers"></head><body>
  <h2>Open Positions</h2><script id="__NEXT_DATA__" type="application/json">{"page":"/careers"}</script>
  <script src="${scriptPath}"></script></body></html>`
const client = (feedUrl = DEPARTMENTS_URL) => `(self.webpackChunk_N_E = self.webpackChunk_N_E || []).push([[9], {
  11: function(r, e, n) { (window.__NEXT_P = window.__NEXT_P || []).push(['/careers', () => { return n(12) }]); },
  12: function(r, e, n) { return currentClient.fetch('${feedUrl}') }
}]);`
const role = (id, city, office) => ({ id, title: 'Operations Lead', company_name: 'Blockchain.com',
  absolute_url: `https://job-boards.greenhouse.io/blockchain/jobs/${id}`, location: { name: city },
  offices: [{ child_ids: [], parent_id: null, ...office }], first_published: '2026-12-21T13:15:00Z',
  content: '<p>Lead employee projects with the operations team and publish delivery plans.</p>' })
const dallas = () => {
  const job = role(123, 'Dallas', { id: 212163, name: 'Dallas', location: 'Dallas' })
  job.content += '<p>Based in our Dallas office with four days per week in-person collaboration</p>'
  return job
}
const departments = rows => JSON.stringify({ departments: [{ id: 1, name: 'Operations', jobs: rows.map(({ content, offices, ...job }) => job) }] })
const jobsBody = jobs => JSON.stringify({ jobs, meta: { total: jobs.length } })

function transport(rows, { closing = rows, activeClient = client(), declared = rows } = {}) {
  const calls = []
  const plan = [[CAREERS_URL, publisher, 'text/html'], [scriptUrl, activeClient, 'application/javascript'],
    [DEPARTMENTS_URL, departments(declared), 'application/json'], [JOBS_URL, jobsBody(rows), 'application/json'],
    [DEPARTMENTS_URL, departments(closing), 'application/json'], [JOBS_URL, jobsBody(closing), 'application/json'],
    [CAREERS_URL, publisher, 'text/html']]
  return { calls, run: () => run({ fetchImpl: async (url, options) => {
    const item = plan[calls.length]
    assert.equal(url, item?.[0])
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    calls.push(url)
    const response = new Response(item[1], { headers: { 'content-type': item[2] } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }) }
}

test('uses current in-office terms and reviewed native office identity for a configured zero', async () => {
  const l = role(124, 'London', { id: 4555, name: 'London', location: 'London, United Kingdom' })
  const fixture = transport([dallas(), l])
  const jobs = await fixture.run()
  const inventory = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0)
  assert.equal(inventory.status, 'complete-inventory')
  assert.equal(inventory.reportedTotal, 2)
  assert.equal(inventory.indiaFacetCount, 0)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.deepEqual(jobs.nativeCollectionEvidence.qualified.map(row => row.countries), [['US'], ['GB']])
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(fixture.calls.length, 7)
})

test('leaves a city-only native worksite unresolved without authored office terms', async () => {
  const job = dallas()
  job.content = '<p>Coordinate public communications about the team in Dallas.</p>'
  const fixture = transport([job])
  const jobs = await fixture.run()
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.deepEqual(jobs.nativeCollectionEvidence.qualified[0].countries, [])
})

test('retains positive India role extraction from a new exact native worksite', async () => {
  const newRole = role(124, 'Pune, India', { id: 233, name: 'Pune', location: 'Pune, Maharashtra, India' })
  const jobs = await transport([newRole]).run()
  assert.equal(jobs.length, 1)
  assert.match(jobs[0].location, /Pune/i)
  assert.equal(jobs[0].postingDate, newRole.first_published)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
})

test('does not read an alternate feed when the active careers route changes its request', async () => {
  const fixture = transport([dallas()], { activeClient: client('https://api.greenhouse.io/v1/boards/other/departments') })
  await assert.rejects(fixture.run(), /did not declare the exact department feed/)
  assert.deepEqual(fixture.calls, [CAREERS_URL, scriptUrl])
})

test('holds when native role IDs do not match the employer-declared departments', async () => {
  const fixture = transport([dallas()], { declared: [{ ...dallas(), id: 301 }] })
  await assert.rejects(fixture.run(), /role identities do not reconcile/)
  assert.equal(fixture.calls.length, 4)
})

test('holds a roster that changes during closing', async () => {
  const fixture = transport([dallas()], { closing: [] })
  await assert.rejects(fixture.run(), /roster changed during collection/)
  assert.equal(fixture.calls.length, 7)
})

test('preserves an exact HTTP 429 access response before reading a body', async () => {
  const body = new ReadableStream({ pull() { assert.fail('Access challenge body was read') } }, { highWaterMark: 0 })
  const response = new Response(body, { status: 429, headers: { 'cf-mitigated': 'challenge' } })
  Object.defineProperty(response, 'url', { value: CAREERS_URL })
  const calls = []
  await assert.rejects(run({ fetchImpl: async url => { calls.push(url); return response } }), error => {
    assert.equal(error.httpStatus, 429)
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.abortRetries, true)
    return true
  })
  assert.deepEqual(calls, [CAREERS_URL])
})
