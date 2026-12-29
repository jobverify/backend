import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { CURRENT_CAREERS_URL } from './currentPublisher.js'

const now = () => '2026-12-29T12:00:00.000Z'
const role = (number, title, location) => {
  const id = '92c1f816-e024-41ad-ae06-70c914ea55' + String(number).padStart(2, '0')
  return { id, title, location, department: 'Product & Design', employment_type: 'full_time',
    posted_at: '2026-12-18T14:28:12.655674+00:00', url: '/careers/' + id + '/apply',
    apply_url: '/api/v1/jobs/' + id + '/applications',
    description_html: '<p>Design practical tools for a product team that supports customers and analyzes recurring service issues.</p>'
      + '<p>Applicants should have experience in product research and taking ideas from early prototypes to accessible tools.</p>' }
}
const careers = roles => `<title>Careers | Split Pay</title><link rel="canonical" href="${CURRENT_CAREERS_URL}">
  <h1>Join Split Pay</h1><h3>Product &amp; Design</h3>
  ${roles.map(job => `<button type="button">${[job.title, job.location].filter(Boolean).join(' ')}</button>`).join('')}
  <script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ page: '/careers', props: { pageProps: { jobs: roles } } })}</script>`
const registered = () => buildScrapers().find(row => row.name === 'split')
const response = (body, status = 200) => {
  const page = new Response(body, { status, headers: { 'content-type': 'text/html' } })
  Object.defineProperty(page, 'url', { value: CURRENT_CAREERS_URL })
  return page
}

test('registered Split Pay reads only its canonical Careers page and holds unknown worksites', async () => {
  const publicRoles = [role(1, 'Product Designer', null), role(2, 'Senior Designer', 'Remote (US)'),
    role(3, 'Experience Designer', 'Bengaluru, India')]
  const gets = []
  const jobs = await registered().run({ now, async fetchImpl(url, init) {
    gets.push(url)
    assert.deepEqual([init.method, init.redirect, init.credentials], ['GET', 'manual', 'omit'])
    return response(careers(publicRoles))
  } })
  assert.deepEqual(gets, [CURRENT_CAREERS_URL, CURRENT_CAREERS_URL])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, publicRoles[2].id)
  assert.equal(jobs[0].company, 'Split Pay')
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].applyUrl, new URL(publicRoles[2].url, CURRENT_CAREERS_URL).href)
  assert.equal(jobs.nativeCollectionEvidence.confirmedForeignCount, 1)
  assert.equal(jobs.nativeCollectionEvidence.unresolvedLocationCount, 1)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('registered Split Pay holds a current role that changes between the two publisher reads', async () => {
  let reads = 0
  await assert.rejects(registered().run({ now, async fetchImpl(url) {
    assert.equal(url, CURRENT_CAREERS_URL)
    return response(careers([role(1, ++reads === 1 ? 'Product Designer' : 'Changed Role', 'Bengaluru, India')]))
  } }), /roster changed between reads/)
  assert.equal(reads, 2)
})

test('registered Split Pay preserves HTTP 403 and stops before attempting another read', async () => {
  const calls = []
  await assert.rejects(registered().run({ now, async fetchImpl(url) {
    calls.push(url)
    return response(null, 403)
  } }), error => error.httpStatus === 403 && error.failureKind === 'blocked_or_access_denied')
  assert.deepEqual(calls, [CURRENT_CAREERS_URL])
})
