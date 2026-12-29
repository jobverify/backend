import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREERS_URL, FEED_URL } from './currentBoard.js'

const provider = getScraperCatalog().find(row => row.source === 'planetscale')
const id = 4052805009
const detailURL = `https://job-boards.greenhouse.io/planetscale/jobs/${id}`
const regionLabel = 'Remote - EMEA, Remote - NA'
const description = '<p>The Solutions Engineer works with customers on database migrations, data models, deployment plans and production troubleshooting.</p>'

function publications(location = regionLabel, policy = true) {
  const office = (officeId, name) => ({ id: officeId, name, location: null, parent_id: 4006143009 })
  const offices = location === regionLabel
    ? [office(4007380009, 'Remote - EMEA'), office(4007382009, 'Remote - NA')]
    : [{ ...office(4000000009, location), location }]
  const row = { id, internal_job_id: 4035970009, title: 'Solutions Engineer', company_name: 'PlanetScale',
    absolute_url: detailURL, location: { name: location }, offices, content: description, updated_at: '2026-12-28T14:00:00Z' }
  const careers = `<title>Careers — PlanetScale</title><link rel="canonical" href="${CAREERS_URL}">
    <h2>Global hiring guidelines</h2>${policy ? '<p>The job post on our career site will identify whether the role is location specific or can be remote.</p>' : ''}
    <h2>Current openings</h2><a href="${detailURL}"><span>Solutions Engineer</span><span>${location}</span></a>`
  const detail = `<title>Job Application for Solutions Engineer at PlanetScale</title><div class="job__location">${location}</div>${description}`
  const bodies = { [CAREERS_URL]: careers, [FEED_URL]: JSON.stringify({ jobs: [row], meta: { total: 1 } }), [detailURL]: detail }
  const calls = []
  return { calls, fetchImpl: async (url, options) => {
    calls.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    assert(Object.hasOwn(bodies, url))
    const response = new Response(bodies[url], { status: 200,
      headers: { 'content-type': url === FEED_URL ? 'application/json' : 'text/html' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }
}

test('both PlanetScale snapshots qualify the reviewed regional worksite without inventing countries', async () => {
  const input = publications()
  const jobs = await createCatalogScraper(provider).run(input)
  assert.deepEqual(input.calls, [CAREERS_URL, FEED_URL, detailURL, CAREERS_URL, FEED_URL, detailURL])
  assert.deepEqual(jobs.nativeCollectionEvidence.worksites[0], { id, countries: [], regions: ['Europe, Middle East and Africa', 'North America'] })
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('a regional label without the current hiring policy preserves unknown India inventory', async () => {
  const input = publications(regionLabel, false)
  const jobs = await createCatalogScraper(provider).run(input)
  assert.deepEqual(input.calls, [CAREERS_URL, FEED_URL, CAREERS_URL, FEED_URL])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('a confirmed India role still goes through the existing API portal normalization', async () => {
  const input = publications('Bengaluru, India')
  const jobs = await createCatalogScraper(provider).run(input)
  assert.equal(jobs.length, 1)
  assert.equal(String(jobs[0].jobId), String(id))
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('a terminal employer response stops network acquisition after the exact publisher', async () => {
  const calls = []
  const fetchImpl = async url => {
    calls.push(url)
    const response = new Response(null, { status: 429 })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  await assert.rejects(createCatalogScraper(provider).run({ fetchImpl }), { httpStatus: 429, failureKind: 'blocked_or_access_denied' })
  assert.deepEqual(calls, [CAREERS_URL])
})
