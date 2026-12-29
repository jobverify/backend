import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD_URL } from './currentCareers.js'
import { CAREERS_URL, run } from './script.js'

const roleURL = `${CAREERS_URL}/7879384003`
const title = 'Senior Product Manager'
const roleText = 'Lead the product roadmap and coordinate with researchers and designers to validate product changes. Analyze release performance and communicate results to stakeholders.'

function pages({ city = 'Tel Aviv', country = 'Israel', code = 'il' } = {}) {
  const careers = `<head><title>Duda Careers</title><link rel="canonical" href="${CAREERS_URL}"></head>
    <h2>Current Job Openings</h2><select class="countries-list"><option value="all">All</option>
      <option value="${code}">${country}</option></select>
    <div class="jobs-list"><div class="job-box ${code}"><a href="/careers/7879384003">
      <span class="title">${title}</span><span class="location">${city}</span></a></div></div>`
  const role = `<head><title>${title} at Duda</title><link rel="canonical" href="${roleURL}"></head>
    <section class="job-hero"><h1>${title}</h1><div class="location">${city}</div></section>
    <div id="grnhse_app"></div><script src="https://boards.greenhouse.io/embed/job_board/js?for=duda"></script>`
  const board = { jobs: [{ id: 7879384003, internal_job_id: 5830363003, title, company_name: 'Duda', location: { name: city },
    first_published: '2026-12-24T12:00:00Z', content: `<p>${roleText}</p>`, absolute_url: `${roleURL}?gh_jid=7879384003`,
    offices: [{ id: 7, name: `${city}, ${code.toUpperCase()}`, location: `${city}, ${country}` }],
  }], meta: { total: 1 } }
  return { careers, role, board }
}

function replay({ careers, role, board }, mutate = () => {}) {
  const plan = [[CAREERS_URL, careers], [roleURL, role], [BOARD_URL, board], [CAREERS_URL, careers], [BOARD_URL, board]]
  const calls = []
  return { calls, fetchImpl: async (url, init) => {
    const [expected, value] = plan[calls.length]
    assert.equal(url, expected)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    const override = mutate(calls.length, value)
    calls.push(url)
    const body = override?.body ?? value
    const response = new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: override?.status ?? 200,
      headers: { 'content-type': url === BOARD_URL ? 'application/json' : 'text/html' } })
    return Object.defineProperty(response, 'url', { value: url })
  } }
}

test('Duda verifies the configured India zero with matching publisher, role and board offices', async () => {
  const input = replay(pages())
  const jobs = await run(input)
  assert.equal(jobs.length, 0)
  assert.equal(input.calls.length, 5)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.reportedTotal, 1)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(evidence.listingComplete, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.configuredBoardIndiaTotal, 0)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.roles[0].country, 'Israel')
})

test('Duda accepts a positively matched India worksite and keeps the original published date', async () => {
  const jobs = await run(replay(pages({ city: 'Bengaluru', country: 'India', code: 'in' })))
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.match(jobs[0].sourceDescription, /Lead the product roadmap/)
  assert.equal(jobs[0].postingDate, '2026-12-24T12:00:00Z')
  assert.equal(jobs.nativeCollectionEvidence.configuredBoardIndiaTotal, 1)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Duda requires an active publisher declaration of its native tenant', async () => {
  const input = replay(pages(), (index, body) => index === 1
    ? { body: body.replace('job_board/js?for=duda', 'job_board/js?for=different') } : null)
  await assert.rejects(run(input), error => error.failureKind === 'coverage_gap' && error.abortRetries)
  assert.equal(input.calls.length, 2)
})

test('Duda withholds the zero when a linked role and native office disagree', async () => {
  const input = replay(pages(), (index, body) => index === 2 ? { body: { ...body, jobs: body.jobs.map(row => ({ ...row,
    offices: [{ name: 'Tel Aviv, IL', location: 'Bengaluru, India' }],
  })) } } : null)
  await assert.rejects(run(input), /office country does not corroborate/)
  assert.equal(input.calls.length, 3)
})

test('Duda stops when the closing native inventory changes', async () => {
  const input = replay(pages(), (index, body) => index === 4 ? { body: { ...body, jobs: body.jobs.map(row => ({ ...row,
    content: '<p>Different employer-authored role responsibilities.</p>',
  })) } } : null)
  await assert.rejects(run(input), /native board changed during verification/)
  assert.equal(input.calls.length, 5)
})

test('Duda preserves and stops on native HTTP rate limits', async () => {
  const input = replay(pages(), index => index === 2 ? { body: 'Rate limit', status: 429 } : null)
  await assert.rejects(run(input), error => error.httpStatus === 429 && error.failureKind === 'blocked_or_access_denied' && error.abortRetries)
  assert.equal(input.calls.length, 3)
})
