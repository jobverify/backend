import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREERS_PAGE_URL, GREENHOUSE_JOBS_API_URL, run } from './script.js'

const client = 'https://redditinc.com/hubfs/hub_generated/template_assets/1/120/230/template_filter.min.js'
const filter = 'const countryMap=countryMapping;searchResults.forEach(function(job){var jobLocation=$("#job-"+job.ref+" .job-location").html();jobsByLocation[jobLocation]=[job]});for(let locName in jobsByLocation){jobsByLocation[locName];let mappedCountry=countryMap[locName];}'
const locations = { 'Chicago, IL': 'United States', 'San Francisco, CA': 'United States', 'Remote - United States': 'United States',
  'Remote - Ontario, Canada': 'Canada', 'Remote - United Kingdom': 'United Kingdom', 'Bangalore, India': 'India' }
const url = id => `https://job-boards.greenhouse.io/reddit/jobs/${id}`
const role = (id, name, place, offices) => ({ id, company_name: 'Reddit', title: name, absolute_url: url(id), location: { name: place },
  offices: offices.map(office => ({ child_ids: [], parent_id: null, ...office })), metadata: [], first_published: '2026-12-22T08:00:00-05:00',
  content: '<p>Design service improvements and work with the engineering team on reliability.</p>' })
const chicago = { id: 48028, name: 'Chicago', location: 'Chicago' }
const sanFrancisco = { id: 10167, name: 'San Francisco', location: 'San Francisco, CA, United States' }
const remoteUS = { id: 88237, name: 'Remote - United States', location: null }
const bangalore = { id: 5400111, name: 'Bangalore', location: 'Bangalore, Karnataka, India' }
const publisher = (jobs, countries) => `<head><title>Careers - Reddit</title><link rel="canonical" href="${CAREERS_PAGE_URL}"></head><body>
  <a href="#jobs">View job openings</a><script>countryMapping = ${JSON.stringify(countries)};</script><script defer src="${client}"></script>
  ${jobs.flatMap(job => job.location.name.split(';').map(location => `<a href="${job.absolute_url}">
  <div class="job-title">${job.title.trim()}</div><div class="job-location">${location.trim()}</div></a>`)).join('')}</body>`
const feed = jobs => JSON.stringify({ jobs, meta: { total: jobs.length } })

function fixture(jobs, { currentFilter = filter, countries = locations, closing = jobs } = {}) {
  const calls = []
  const plan = [[CAREERS_PAGE_URL, publisher(jobs, countries), 'text/html'], [client, currentFilter, 'text/javascript'],
    [GREENHOUSE_JOBS_API_URL, feed(jobs), 'application/json'], [GREENHOUSE_JOBS_API_URL, feed(closing), 'application/json'],
    [CAREERS_PAGE_URL, publisher(closing, countries), 'text/html']]
  return { calls, run: () => run({ fetchImpl: async (target, options) => {
    const expected = plan[calls.length]
    assert.equal(target, expected?.[0])
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    calls.push(target)
    const response = new Response(expected[1], { headers: { 'content-type': expected[2] } })
    Object.defineProperty(response, 'url', { value: target })
    return response
  } }) }
}

test('groups duplicate worksite cards and verifies foreign worksite and office scopes through closing', async () => {
  const detailed = role(100, 'Engineer I ', 'Chicago, IL; San Francisco, CA', [chicago, sanFrancisco])
  const remote = role(101, 'Remote Engineer', 'Remote - Ontario, Canada', [remoteUS])
  const captured = fixture([detailed, remote])
  const jobs = await captured.run()
  const inventory = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0)
  assert.equal(inventory.status, 'complete-inventory')
  assert.equal(inventory.reportedTotal, 2)
  assert.equal(inventory.indiaFacetCount, 0)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.equal(jobs.sourceAudit.currentBoard.observedCards, 3)
  assert.deepEqual(jobs.sourceAudit.currentBoard.qualified[1].countries, ['Canada'])
  assert.deepEqual(jobs.sourceAudit.currentBoard.qualified[1].nativeOfficeCountries, ['United States'])
  assert.equal(captured.calls.length, 5)
})

test('holds a native India office when the current published worksite gives a different country', async () => {
  const jobs = await fixture([role(100, 'Engineer I', 'Remote - Ontario, Canada', [bangalore])]).run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.deepEqual(jobs.sourceAudit.currentBoard.qualified[0].nativeOfficeCountries, ['India'])
})

test('preserves the native publication date and original record for a proven India role', async () => {
  const india = role(100, 'Engineer I', 'Bangalore, India', [bangalore])
  const jobs = await fixture([india]).run()
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].postingDate, india.first_published)
  assert.deepEqual(jobs[0].sourceNativeRecord, india)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
})

test('stops before the native feed if the active careers filter no longer applies the country declaration', async () => {
  const captured = fixture([], { currentFilter: 'const countryMap=countryMapping; console.info(countryMap);' })
  await assert.rejects(captured.run(), /no longer uses the published country mapping/)
  assert.deepEqual(captured.calls, [CAREERS_PAGE_URL, client])
})

test('holds the result when the closing role roster changes', async () => {
  const principal = role(100, 'Engineer', 'Remote - United States', [remoteUS])
  const captured = fixture([principal], { closing: [] })
  await assert.rejects(captured.run(), /roster changed during closing/)
  assert.equal(captured.calls.length, 5)
})

test('does not read further when the exact registered publisher returns a terminal status', async () => {
  const calls = []
  const reply = new Response(null, { status: 429, headers: { 'cf-mitigated': 'challenge' } })
  Object.defineProperty(reply, 'url', { value: CAREERS_PAGE_URL })
  await assert.rejects(run({ fetchImpl: async url => { calls.push(url); return reply } }), error => {
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.httpStatus, 429)
    return true
  })
  assert.deepEqual(calls, [CAREERS_PAGE_URL])
})
