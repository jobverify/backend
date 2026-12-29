import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD_URL, CAREERS_URL, FEED_URL } from './currentBoard.js'
import { run } from './script.js'

const employer = `<head><title>Define the Future of Offensive Security</title><link rel="canonical" href="${CAREERS_URL}"></head>
  <img alt="Cobalt"><a href="${BOARD_URL}">View Open Roles</a>`
const originalDate = '2026-12-24T12:00:00Z'
const content = '<p>Build reliable product services, coordinate production releases, and align implementation with functional requirements.</p>'
const urlFor = id => `${BOARD_URL}/jobs/${id}`

function record(id, title, location) {
  return { id, title, location: { name: location }, absolute_url: urlFor(id), internal_job_id: id - 10,
    company_name: 'Cobalt', first_published: originalDate, content, offices: [{ name: 'Remote', location: null }] }
}

function board(rows) {
  return `<head><title>Jobs at Cobalt</title><link rel="canonical" href="${BOARD_URL.replace('https:', 'http:')}"></head>
    <h1>Cobalt Careers: Current openings</h1>${rows.map(row => `<a href="${row.absolute_url}">
      <span class="body--medium">${row.title}</span><span class="body--metadata">${row.location.name}</span></a>`).join('')}`
}

function detail(row, worksite) {
  return `<head><title>Job Application for ${row.title} at Cobalt</title><link rel="canonical" href="${row.absolute_url}"></head>
    <h1>${row.title}</h1><div class="job__location">${row.location.name}</div>
    <div class="job__description"><p>${worksite}</p>${row.content}</div>`
}

function playback(rows, details = new Map(), revise = () => {}) {
  const feed = { jobs: rows, meta: { total: rows.length } }
  const plan = [[CAREERS_URL, employer], [BOARD_URL, board(rows)], [FEED_URL, feed],
    ...[...details].map(([row, text]) => [row.absolute_url, detail(row, text)]),
    [CAREERS_URL, employer], [BOARD_URL, board(rows)], [FEED_URL, feed]]
  const calls = []
  return { calls, fetchImpl: async (url, init) => {
    const [expected, body] = plan[calls.length]
    assert.equal(url, expected)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    const override = revise(calls.length, body)
    calls.push(url)
    const value = override?.body ?? body
    const response = new Response(typeof value === 'string' ? value : JSON.stringify(value), {
      status: override?.status ?? 200, headers: { 'content-type': url === FEED_URL ? 'application/json' : 'text/html' },
    })
    return Object.defineProperty(response, 'url', { value: url })
  } }
}

test('Cobalt reconciles all roles and preserves both distinct remote country holds', async () => {
  const contractor = record(415, 'Independent Consultant', 'Remote - Freelancer Part Time')
  const staff = record(853, 'Software Engineer', 'Remote')
  const usa = record(694, 'Product Manager', 'Remote - US (East Coast)')
  const input = playback([contractor, usa, staff], new Map([[contractor, 'Based outside of the US'],
    [staff, 'Cobalt is an E-Verify employer in the United States.']]))
  const jobs = await run(input)
  assert.equal(input.calls.length, 8)
  assert.equal(jobs.length, 0)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, 3)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.configuredBoardIndiaTotal, null)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.unqualifiedRoleCountries, 2)
  assert.deepEqual(audit.roles.map(role => role.country), [null, 'United States', null])
  assert.equal(audit.roles[0].authoredRestriction, 'outside the United States')
})

test('Cobalt qualifies a board with a single mutually declared U.S. worksite', async () => {
  const input = playback([record(694, 'Product Manager', 'Remote - US (East or Central)')])
  const jobs = await run(input)
  assert.equal(input.calls.length, 6)
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Cobalt sends a confirmed India role through the established production mapping', async () => {
  const row = record(694, 'Software Engineer', 'Bengaluru, India')
  const jobs = await run(playback([row]))
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].city, 'Bengaluru')
  assert.equal(jobs[0].postingDate, originalDate)
  assert.equal(jobs[0].nativeSourceRecord.location.name, row.location.name)
  assert.equal(jobs[0].officialAtsBinding.verified, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Cobalt admits an explicit India worksite in the exact role and retains the original native model', async () => {
  const row = record(694, 'Software Engineer', 'Remote')
  const jobs = await run(playback([row], new Map([[row, 'Must be based in India.']])))
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].nativeSourceRecord.location.name, 'Remote')
  assert.equal(jobs[0].sourceLocationEvidence.provenance, 'exact authored role worksite')
})

test('Cobalt rejects a changed hosted roster before relying on the closing feed', async () => {
  const row = record(694, 'Software Engineer', 'Remote - US (East Coast)')
  const input = playback([row], new Map(), (index, body) => index === 4
    ? { body: body.replace('East Coast', 'East or Central') } : null)
  await assert.rejects(run(input), /Hosted Cobalt board changed/)
  assert.equal(input.calls.length, 5)
})

test('Cobalt preserves the original native rate limit and stops acquisition', async () => {
  const input = playback([record(694, 'Software Engineer', 'Remote - US (East Coast)')], new Map(),
    index => index === 2 ? { body: 'Too Many Requests', status: 429 } : null)
  await assert.rejects(run(input), error => error.httpStatus === 429 && error.failureKind === 'blocked_or_access_denied' && error.abortRetries)
  assert.equal(input.calls.length, 3)
})
