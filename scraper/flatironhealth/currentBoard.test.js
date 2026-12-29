import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREERS_URL, FEED_URL, POSITIONS_URL } from './currentBoard.js'
import { run } from './script.js'

const roleRoot = `${POSITIONS_URL}/job`
const publisher = `<head><title>Careers | Flatiron Health</title><link rel="canonical" href="${CAREERS_URL}"></head>
  <a href="${POSITIONS_URL}">View open positions</a>`
const ny = { id: 1, name: 'NY office', location: 'New York, NY, United States' }
const london = { id: 2, name: 'London office', location: 'London, England, United Kingdom' }
const firstPublished = '2026-12-27T09:00:00-05:00'

function role(id, location, office, preferred = office.name) {
  return { id, internal_job_id: id - 1, title: `Software Engineer ${id}`, company_name: 'Flatiron Health',
    absolute_url: `${roleRoot}?gh_jid=${id}`, location: { name: location }, offices: [office],
    metadata: [{ name: 'Preferred Primary Location', value: preferred }], first_published: firstPublished,
    content: '<p>Develop and maintain production software services, collaborate on architecture reviews, and improve reliability.</p>' }
}

function positions(rows) {
  return `<head><title>Open Positions | Flatiron Health</title><link rel="canonical" href="${POSITIONS_URL}"></head>
    <ul>${rows.map(row => `<li><h3>Engineering</h3><a href="${row.absolute_url}">${row.title}</a><p>${row.location.name}</p></li>`).join('')}</ul>`
}

function roleBody(row, location = row.location.name) {
  return `<head><title>Open Positions - Job Opening</title><link rel="canonical" href="${roleRoot}"></head>
    <h1>${row.title}</h1><h2>${location}</h2><div id="grnhse_app"></div>
    <script src="https://boards.greenhouse.io/embed/job_board/js?for=flatironhealth"></script>`
}

function replay(rows, exceptions = [], mutate = () => {}) {
  const first = rows[0]
  const feed = { jobs: rows, meta: { total: rows.length } }
  const plan = [[CAREERS_URL, publisher], [POSITIONS_URL, positions(rows)], [first.absolute_url, roleBody(first)], [FEED_URL, feed],
    ...exceptions.map(item => [item.absolute_url, roleBody(item)]), [CAREERS_URL, publisher], [POSITIONS_URL, positions(rows)],
    [first.absolute_url, roleBody(first)], [FEED_URL, feed]]
  const calls = []
  return { calls, fetchImpl: async (url, init) => {
    const [expected, value] = plan[calls.length]
    assert.equal(url, expected)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    const override = mutate(calls.length, value)
    const body = override?.body ?? value
    calls.push(url)
    return Object.defineProperty(new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status: override?.status ?? 200, headers: { 'content-type': url === FEED_URL ? 'application/json' : 'text/html' },
    }), 'url', { value: url })
  } }
}

test('Flatiron Health preserves the exact published worksite across foreign team offices and preferred offices', async () => {
  const initial = role(101, 'NY office', ny)
  const cross = role(102, 'Seattle, Washington', london)
  const input = replay([initial, cross], [cross])
  const jobs = await run(input)
  assert.equal(input.calls.length, 9)
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  const evidence = jobs.nativeCollectionEvidence.roles[1]
  assert.deepEqual(evidence.countries, ['United States'])
  assert.deepEqual(evidence.teamOffices.map(item => item.country), ['United Kingdom'])
  assert.equal(evidence.preferredPrimaryLocation, 'London office')
  assert.equal(evidence.exactRoleWorksiteConfirmed, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Flatiron Health resolves the published contractor office using the matching current address and exact role', async () => {
  const initial = role(101, 'NY office', ny)
  const contractor = role(102, 'NY office ', { id: 3, name: 'Contingent Worker - Domestic', location: null }, 'NY office')
  const jobs = await run(replay([initial, contractor], [contractor]))
  const evidence = jobs.nativeCollectionEvidence.roles[1]
  assert.deepEqual(evidence.countries, ['United States'])
  assert.equal(evidence.teamOffices[0].country, null)
  assert.equal(evidence.exactRoleWorksiteConfirmed, true)
})

test('Flatiron Health withholds exhaustive India evidence when an attached office adds possible India scope', async () => {
  const initial = role(101, 'NY office', ny)
  const conflicting = role(102, 'Seattle, Washington', { id: 3, name: 'India office', location: 'Bengaluru, India' })
  const jobs = await run(replay([initial, conflicting]))
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('Flatiron Health preserves a positively qualified India role and its original date', async () => {
  const initial = role(101, 'Bengaluru, India', { id: 3, name: 'India office', location: 'Bengaluru, India' })
  const jobs = await run(replay([initial]))
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].postingDate, firstPublished)
  assert.equal(jobs[0].officialAtsBinding.verified, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Flatiron Health stops on an exact role whose worksite contradicts its published card', async () => {
  const initial = role(101, 'NY office', ny)
  const cross = role(102, 'Seattle, Washington', london)
  const input = replay([initial, cross], [cross], index => index === 4 ? { body: roleBody(cross, 'London office') } : null)
  await assert.rejects(run(input), /role, worksite or active Greenhouse declaration changed/)
  assert.equal(input.calls.length, 5)
})

test('Flatiron Health preserves a terminal rate limit before admitting the declared native feed', async () => {
  const initial = role(101, 'NY office', ny)
  const input = replay([initial], [], index => index === 2 ? { body: 'Too Many Requests', status: 429 } : null)
  await assert.rejects(run(input), error => error.httpStatus === 429 && error.failureKind === 'blocked_or_access_denied' && error.abortRetries)
  assert.equal(input.calls.length, 3)
})
