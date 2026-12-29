import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { BRAND_CAREERS_URL, CANONICAL_CAREERS_URL, LEGACY_CAREERS_URL, LOCALE_CAREERS_URL, PROFESSIONAL_CAREERS_URL } from './currentCareers.js'
import { run } from './script.js'

// Synthetic rendered-market controls. The current publication and seven role details are replayed separately.
const id = '12345678-1234-1234-1234-123456789abc'
const rolePath = `/en-id/careers/${id}`
const roleTitle = 'Synthetic System Analyst'
const listing = `<!doctype html><html><head><title>Careers | Gojek</title>
<link rel="canonical" href="${CANONICAL_CAREERS_URL}"></head><body><h1>Find Your Next Big Opportunity</h1>
<table><tr><th>Role</th><th>Department</th><th>Location</th></tr><tr><td><a href="${rolePath}">${roleTitle}</a></td>
<td>Gojek - Data</td><td>Singapore</td></tr></table>
<table><tr><th>Role</th><th>Location</th></tr><tr><td><a href="${rolePath}">${roleTitle}</a></td><td>Singapore</td></tr></table>
<footer><a href="/en-id/careers">Student</a><a href="https://gojek.jobs">Professional</a>
<p>Gojek is a trademark of PT GoTo Gojek Tokopedia Tbk.</p></footer></body></html>`
const steps = [LEGACY_CAREERS_URL, BRAND_CAREERS_URL, LOCALE_CAREERS_URL, CANONICAL_CAREERS_URL, PROFESSIONAL_CAREERS_URL]

function replay(mutate = packet => packet, onAudit) {
  const htmlPage = { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: listing }
  const pages = [
    { status: 301, headers: { location: BRAND_CAREERS_URL }, body: '' },
    { status: 307, headers: { location: '/en-id//careers' }, body: '' },
    htmlPage, htmlPage, { status: 301, headers: { location: LEGACY_CAREERS_URL }, body: '' },
  ]
  const requests = []
  const jobs = run({ onAudit, fetchImpl: async (url, init) => {
    const index = requests.length
    assert.equal(url, steps[index])
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    requests.push(url)
    const page = mutate({ ...pages[index], url }, index)
    return Object.defineProperty(new Response(page.body, { status: page.status, headers: page.headers }), 'url', { value: page.url })
  } })
  return { jobs, requests }
}

test('current Gojek matching role views and the Professional loop preserve unknown India scope', async () => {
  let audit
  const execution = replay(undefined, value => { audit = value })
  const jobs = await execution.jobs
  assert.deepEqual(execution.requests, steps)
  assert.equal(jobs.length, 0)
  assert.equal(audit.professionalCareersLoop, true)
  assert.equal(audit.observations.length, 1)
  assert.equal(audit.observations[0].location, 'Singapore')
  assert.equal(audit.observations[0].legalHiringEmployer, null)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).surface, CANONICAL_CAREERS_URL)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

for (const [name, index, edit, message] of [
  ['an unreviewed legacy redirect', 0, page => ({ ...page, headers: { location: 'https://another.example/careers' } }), /changed final URL/],
  ['a changed Indonesian redirect', 1, page => ({ ...page, headers: { location: '/id-id/careers' } }), /locale redirect changed/],
  ['an unrelated locale identity', 2, page => ({ ...page, body: page.body.replace('Careers | Gojek', 'Careers | Other Company') }), /careers identity/],
  ['a foreign department', 2, page => ({ ...page, body: page.body.replace('Gojek - Data', 'Other Brand - Data') }), /role identity/],
  ['conflicting compact location', 2, page => ({ ...page, body: page.body.replace('<td>Singapore</td></tr></table>\n<footer>', '<td>India</td></tr></table>\n<footer>') }), /role views disagree/],
  ['a changed canonical roster', 3, page => ({ ...page, body: page.body.replaceAll(roleTitle, 'Different Role') }), /locale and canonical role views disagree/],
  ['a Professional destination change', 4, page => ({ ...page, headers: { location: 'https://jobs.lever.co/GoToGroup' } }), /Professional careers destination changed/],
]) {
  test(`current Gojek stops at ${name}`, async () => {
    const execution = replay((page, offset) => offset === index ? edit(page) : page)
    await assert.rejects(execution.jobs, error => error.code === 'GOJEK_COVERAGE_GAP' && message.test(error.message))
    assert.deepEqual(execution.requests, steps.slice(0, index + 1))
  })
}

test('current Gojek does not audit or follow another route after a Vercel challenge', async () => {
  const execution = replay((page, index) => index === 2 ? { ...page, status: 200,
    headers: { 'x-vercel-mitigated': 'challenge' }, body: '<title>Vercel Security Checkpoint</title>' } : page,
  () => assert.fail('Access denial cannot produce a role audit'))
  await assert.rejects(execution.jobs, error => error.status === 200 && error.requestUrl === LOCALE_CAREERS_URL
    && error.abortRetries === true && error.inventoryEvidence.indiaFacetCount === null && error.inventoryEvidence.lifecycleCleanupAllowed === false)
  assert.deepEqual(execution.requests, steps.slice(0, 3))
})
