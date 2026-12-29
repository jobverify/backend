import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREERS_URL, FEED_URL } from './currentBoard.js'
import { run } from './script.js'

const nativeURL = id => `https://job-boards.greenhouse.io/censys/jobs/${id}`
const firstPublished = '2026-12-26T10:15:00Z'
const description = '<p>Develop and maintain production services, review system design choices, and collaborate with the reliability team.</p>'

function role(id, name, { office = 'Remote', officeLocation = null } = {}) {
  return { id, internal_job_id: id - 10, absolute_url: nativeURL(id), location: { name },
    company_name: 'Censys', title: `Software Engineer ${id} `, first_published: firstPublished, content: description,
    offices: [{ id: 41, name: office, location: officeLocation }] }
}

function careers(rows) {
  return `<head><title>Careers at Censys Join a Team with Purpose</title><link rel="canonical" href="${CAREERS_URL}"></head>
    <h2>Open Positions</h2>${rows.map(row => `<a class="job-board__link" href="${row.absolute_url}">
      <span class="job-board__title">${row.title}</span><span class="job-board__location">${row.location.name}</span></a>`).join('')}`
}

function hosted(row, statement) {
  return `<head><title>Job Application for ${row.title.trim()} at Censys</title><link rel="canonical" href="${row.absolute_url}"></head>
    <h1>${row.title}</h1><div class="job__location">${row.location.name}</div>
    <div class="job__description"><p>${statement}</p>${row.content}</div>`
}

function replay(rows, details = new Map(), mutate = () => {}) {
  const model = { jobs: rows, meta: { total: rows.length } }
  const paths = [[CAREERS_URL, careers(rows)], [FEED_URL, model],
    ...[...details].map(([row, statement]) => [row.absolute_url, hosted(row, statement)]),
    [CAREERS_URL, careers(rows)], [FEED_URL, model]]
  const calls = []
  return { calls, fetchImpl: async (url, init) => {
    const [expected, original] = paths[calls.length]
    assert.equal(url, expected)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    const patch = mutate(calls.length, original)
    calls.push(url)
    const body = patch?.body ?? original
    return Object.defineProperty(new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status: patch?.status ?? 200, headers: { 'content-type': url === FEED_URL ? 'application/json' : 'text/html' },
    }), 'url', { value: url })
  } }
}

test('Censys verifies explicit U.S. and Canada posting scope after ordinary whitespace normalization', async () => {
  const input = replay([role(201, ' Remote (US/Canada) '), role(202, 'Remote (United States- Washington, D.C. or DMV Area)')])
  const jobs = await run(input)
  assert.equal(jobs.length, 0)
  assert.equal(input.calls.length, 4)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.deepEqual(jobs.nativeCollectionEvidence.roles.map(item => item.countries), [['United States', 'Canada'], ['United States']])
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Censys preserves regions and an India hold where the author supplies no country boundary', async () => {
  const asean = role(201, 'ASEAN Territory', { office: 'Remote - APAC' })
  const emea = role(202, 'Remote (EMEA)', { office: 'Remote - EMEA' })
  const authored = new Map([[asean, 'This position requires you to be in the ASEAN region.'],
    [emea, 'This position is located remotely within EMEA with no expectation to work from an office.']])
  const jobs = await run(replay([asean, emea], authored))
  const audit = jobs.nativeCollectionEvidence
  assert.deepEqual(audit.roles.map(item => [item.region, item.countries, item.indiaScope]), [['ASEAN', [], false], ['EMEA', [], null]])
  assert.equal(audit.indiaScopeHolds, 1)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('Censys corroborates a generic Remote post with its exact authored Singapore requirement', async () => {
  const remote = role(201, 'Remote ')
  const authored = new Map([[remote, 'This position is located remotely but requires you to be in Singapore (Singapore time zone).']])
  const jobs = await run(replay([remote], authored))
  assert.deepEqual(jobs.nativeCollectionEvidence.roles[0].countries, ['Singapore'])
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
})

test('Censys retains a positively confirmed India worksite and the original publication date', async () => {
  const jobs = await run(replay([role(201, 'Bengaluru, India')]))
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].postingDate, firstPublished)
  assert.equal(jobs[0].nativeSourceRecord.location.name, 'Bengaluru, India')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Censys holds a listed foreign primary location with a contradictory addressed native office', async () => {
  const jobs = await run(replay([role(201, 'Remote (US/Canada)', { office: 'India', officeLocation: 'India' })]))
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs.nativeCollectionEvidence.indiaScopeHolds, 1)
})

test('Censys preserves the exact hosted HTTP rate limit and stops further reads', async () => {
  const remote = role(201, 'Remote')
  const input = replay([remote], new Map([[remote, 'This position requires you to be in Singapore.']]), index => index === 2
    ? { body: 'Rate limit', status: 429 } : null)
  await assert.rejects(run(input), error => error.httpStatus === 429 && error.failureKind === 'blocked_or_access_denied' && error.abortRetries)
  assert.equal(input.calls.length, 3)
})
