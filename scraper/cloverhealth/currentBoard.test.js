import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD, CAREERS, EMBED, FEED, LOCALIZED_OPENINGS, OPENINGS, roleUrl } from './currentBoard.js'
import { run } from './script.js'

const document = (title, canonical, body) => `<head><title>${title}</title><link rel="canonical" href="${canonical}"></head>
  <body>${body}</body>`
const publisher = document('Careers | Clover Health', CAREERS, `<a href="${LOCALIZED_OPENINGS}">Open positions</a>`)
const openings = document('Current Openings | Clover Health', OPENINGS, `<h2>Current Openings</h2><script src="${EMBED}"></script>`)
const embed = `window.Grnhse = {\n  boardURI: '${BOARD}',\n};`
const post = (id, title, location, office) => ({ id, title, company_name: 'Clover Health', absolute_url: roleUrl(id),
  location: { name: location }, offices: [{ child_ids: [], parent_id: null, ...office }], first_published: '2026-12-22T08:30:00Z',
  content: '<p>Lead product updates with the existing engineering and operations teams.</p>' })
const georgia = { id: 84659, name: 'Field - Georgia', location: null }
const broad = { id: 61839, name: 'All locations', location: null }
const canada = { id: 84653, name: 'Remote - Canada', location: null }
const board = jobs => document('Jobs at Clover Health', BOARD, `<h1>Current Openings</h1><h2>${jobs.length} jobs</h2>
  ${jobs.map(job => `<a href="${job.absolute_url}"><p class="body--medium">${job.title}</p>
  <p class="body--metadata">${job.location.name}</p></a>`).join('')}`)
const feed = jobs => JSON.stringify({ jobs, meta: { total: jobs.length } })
const detail = job => document(`Job Application for ${job.title} at Clover Health`, job.absolute_url,
  `<h1>${job.title}</h1><div class="job__location">${job.location.name}</div>`)

function fixture(jobs, { redirect = '/about-us/current-openings', details = [], closing = jobs } = {}) {
  const calls = []
  const entry = [[CAREERS, publisher], [LOCALIZED_OPENINGS, null, 302, { location: redirect }], [OPENINGS, openings]]
  const captures = [...entry, [EMBED, embed], [BOARD, board(jobs)], [FEED, feed(jobs)],
    ...details, [BOARD, board(closing)], [FEED, feed(closing)], ...entry]
  return { calls, run: () => run({ fetchImpl: async (url, options) => {
    const item = captures[calls.length]
    assert.equal(item?.[0], url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    calls.push(url)
    const type = url === FEED ? 'application/json' : 'text/html'
    const response = new Response(item[1], { status: item[2] ?? 200, headers: { 'content-type': type, ...item[3] } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }) }
}

test('verifies the localized openings redirect and published international scope with exact hosted checks', async () => {
  const field = post(101, 'Medical Assistant', 'Field - Georgia', georgia)
  const remote = post(102, 'Legal Analyst', 'Remote - USA', broad)
  const developer = post(103, 'Software Developer', 'Remote - Canada', canada)
  const captured = fixture([field, remote, developer], { details: [[roleUrl(101), detail(field)], [roleUrl(102), detail(remote)]] })
  const jobs = await captured.run()
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.deepEqual(jobs.nativeCollectionEvidence.corroborated, [101, 102])
  assert.deepEqual(jobs.nativeCollectionEvidence.qualified.map(row => row.worksite.country), ['US', 'US', 'CA'])
  assert.equal(captured.calls.length, 13)
})

test('stops on a changed localized redirect before reading a different authority', async () => {
  const captured = fixture([], { redirect: 'https://unexpected.example/openings' })
  await assert.rejects(captured.run(), error => error.httpStatus === 302)
  assert.deepEqual(captured.calls, [CAREERS, LOCALIZED_OPENINGS])
})

test('holds a Georgia role when its exact hosted detail shows another published worksite', async () => {
  const field = post(101, 'Medical Assistant', 'Field - Georgia', georgia)
  const captured = fixture([field], { details: [[roleUrl(101), detail(field).replace('Field - Georgia', 'Remote')]] })
  await assert.rejects(captured.run(), /hosted role did not corroborate its current posted workplace/)
  assert.equal(captured.calls.at(-1), roleUrl(101))
})

test('retains full native criteria for an explicit India role through the production scraper', async () => {
  const engineer = post(101, 'Application Engineer', 'Pune, India', { id: 23005, name: 'Pune', location: 'Pune, Maharashtra, India' })
  const jobs = await fixture([engineer]).run()
  assert.equal(jobs.length, 1)
  assert.match(jobs[0].location, /Pune/i)
  assert.equal(jobs[0].postingDate, engineer.first_published)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
})

test('halts on a terminal role response without requesting a different role or closing roster', async () => {
  const field = post(101, 'Medical Assistant', 'Field - Georgia', georgia)
  const remote = post(102, 'Legal Analyst', 'Remote - USA', broad)
  const captured = fixture([field, remote], { details: [[roleUrl(101), null, 429, { 'cf-mitigated': 'challenge' }]] })
  await assert.rejects(captured.run(), error => error.failureKind === 'blocked_or_access_denied' && error.httpStatus === 429)
  assert.equal(captured.calls.at(-1), roleUrl(101))
})
