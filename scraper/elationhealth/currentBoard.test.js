import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD, CAREERS, EMBED, FEED } from './currentBoard.js'
import { run } from './script.js'

const publisher = `<head><title>Careers at Elation Health</title><link rel="canonical" href="${CAREERS}"></head>
  <body><h2>Position Openings</h2><script src="${EMBED}"></script></body>`
const embed = `window.Grnhse = {\n  boardURI: '${BOARD}',\n};`
const role = (id, title, location, office = { id: 75585, name: 'Remote', location: null }) => ({
  id, title, location: { name: location }, company_name: 'Elation Health', absolute_url: `${CAREERS}?gh_jid=${id}`,
  offices: [{ child_ids: [], parent_id: null, ...office }], first_published: '2026-12-22T12:00:00-05:00',
  content: '<p>Maintain the production application and review changes for reliability.</p>',
})
const board = jobs => `<head><title>Jobs at Elation Health</title></head><body>
  <h1>Current openings at Elation Health</h1><h2>${jobs.length} jobs</h2>${jobs.map(job => `
  <a href="${job.absolute_url}"><p class="body--medium">${job.title}<span class="tag-container"> New</span></p>
  <p class="body--metadata">${job.location.name}</p></a>`).join('')}</body>`
const feed = jobs => JSON.stringify({ jobs, meta: { total: jobs.length } })

function capture(jobs, closingJobs = jobs) {
  const calls = []
  const plan = [[CAREERS, publisher], [EMBED, embed], [BOARD, board(jobs)], [FEED, feed(jobs)],
    [BOARD, board(closingJobs)], [FEED, feed(closingJobs)], [CAREERS, publisher]]
  return { calls, run: () => run({ fetchImpl: async (url, options) => {
    const item = plan[calls.length]
    assert.equal(item?.[0], url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    calls.push(url)
    const response = new Response(item[1], { headers: { 'content-type': url === FEED ? 'application/json' : 'text/html' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }) }
}

test('keeps an unqualified Remote role while reconciling the complete current roster', async () => {
  const first = role(111, 'Staff Software Engineer', 'US or Canada - Remote')
  first.content += '<p>This role is open to candidates in the US, Canada, and New Zealand.</p>'
  const fixture = capture([first, role(112, 'Director, Customer Services', 'Remote')])
  const jobs = await fixture.run()
  const inventory = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, 2)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.deepEqual(jobs.nativeCollectionEvidence.qualified.map(row => row.countries), [['US', 'CA', 'NZ'], []])
  assert.equal(fixture.calls.length, 7)
})

test('qualifies a complete configured result when every matching role has explicit foreign worksite scope', async () => {
  const fixture = capture([role(111, 'Operations Principal', 'US- Remote'), role(112, 'Billing Specialist', 'Canada - Remote')])
  const jobs = await fixture.run()
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'complete-inventory')
  assert.equal(inventory.indiaFacetCount, 0)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
})

test('retains the established extraction of an explicit India role with its native publication date', async () => {
  const first = role(111, 'Application Engineer', 'Pune, India', { id: 202, name: 'Pune', location: 'Pune, Maharashtra, India' })
  const fixture = capture([first])
  const jobs = await fixture.run()
  assert.equal(jobs.length, 1)
  assert.match(jobs[0].location, /Pune/i)
  assert.equal(jobs[0].postingDate, first.first_published)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
})

test('holds the configured result if the closing renderer and feed both change position scope', async () => {
  const initial = [role(111, 'Operations Principal', 'US- Remote')]
  const fixture = capture(initial, [role(111, 'Operations Principal', 'Remote')])
  await assert.rejects(fixture.run(), /configured roster changed during collection/)
  assert.equal(fixture.calls.length, 7)
})

test('stops on the first terminal access response before reading its body', async () => {
  const body = new ReadableStream({ pull() { assert.fail('Access challenge body was read') } }, { highWaterMark: 0 })
  const response = new Response(body, { status: 429, headers: { 'cf-mitigated': 'challenge' } })
  Object.defineProperty(response, 'url', { value: CAREERS })
  const calls = []
  await assert.rejects(run({ fetchImpl: async url => { calls.push(url); return response } }), error => {
    assert.equal(error.httpStatus, 429)
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.abortRetries, true)
    return true
  })
  assert.deepEqual(calls, [CAREERS])
})
