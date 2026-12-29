import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { readInventoryDelegationEvidence } from '../../scraper-support/utils/inventoryDelegationEvidence.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREERS_URL } from './currentDelegation.js'

const fivetranCareers = 'https://www.fivetran.com/careers'
const feed = 'https://boards-api.greenhouse.io/v1/boards/fivetran/jobs?content=true'
const office = 'Bengaluru, Karnataka, India, APAC'
const date = '2026-12-29T10:00:00.000Z'
const role = (id, priority = null) => ({
  id,
  title: 'Staff Software Engineer',
  company_name: 'Fivetran ',
  location: { name: office },
  absolute_url: 'https://www.fivetran.com/careers/job?gh_jid=' + id,
  requisition_id: 'REQUISITION-' + id,
  first_published: '2026-12-03T12:00:00.000Z',
  updated_at: '2026-12-18T10:00:00.000Z',
  application_deadline: null,
  metadata: [{ name: 'Priority Status', value: priority }],
})
const jobDetails = summary => ({
  ...summary,
  offices: [{ location: office, country: null }],
  departments: [{ name: 'Engineering' }],
  content: '<p>Build the data products that help engineering teams operate reliable services. Lead design reviews, investigate production reliability issues and maintain documentation for daily operations.</p>'
    + '<p>Applicants should have experience developing production software, collaborating with product teams and reviewing changes for correctness, scalability and maintainability.</p>',
})
const publishedRoles = [role(101), role(102, 'P3 (Future Open)')]
const jsx = (name, props) => ['$', name, null, props]
const section = jsx('section', { id: 'roles', children: [
  jsx('h2', { id: 'open-roles-at-dbt-labs', children: 'Open roles at dbt Labs' }),
  jsx('$3', { children: '$L2' }),
] })
const publisher = '<link rel="canonical" href="' + CAREERS_URL + '">'
  + '<h1>Come build with us at dbt Labs</h1><h2>dbt Labs + Fivetran</h2>'
  + '<h2 id="open-roles-at-dbt-labs">Open roles at dbt Labs</h2>'
  + '<script>self.__next_f.push(' + JSON.stringify([1, [
    '1:' + JSON.stringify(section),
    '2:' + JSON.stringify(jsx('$L4', { departments: [{ name: 'Engineering', jobs: publishedRoles }] })),
    '4:I' + JSON.stringify([72643, [], 'JobListClient']),
  ].join('\n') + '\n']) + ')</script>'
const canonical = '<link rel="canonical" href="' + fivetranCareers + '">'
  + '<title>Experience ownership, impact, and recognition at Fivetran | Careers at Fivetran</title>'
  + '<h1>Together, we power the data revolution</h1>'
  + '<a href="https://my.greenhouse.io/users/sign_in?job_board=fivetran">Create job alert at Fivetran</a>'
  + '<p>Bengaluru | India. Sydney | Australia. Careers@fivetran.com</p>'
const inventory = { jobs: publishedRoles.map(jobDetails), meta: { total: publishedRoles.length } }
const response = (url, body, status = 200, headers = {}) => {
  const item = new Response(body, { status, headers: { 'content-type': url === feed ? 'application/json' : 'text/html', ...headers } })
  Object.defineProperty(item, 'url', { value: url })
  return item
}
const runner = () => buildScrapers().find(item => item.name === 'dbtlabs')

test('registered dbt Labs reconciles current India records under their original Fivetran employer', async () => {
  const calls = []
  const jobs = await runner().run({ now: () => date, async fetchImpl(url, init) {
    calls.push([url, init.method, init.redirect, init.credentials])
    return response(url, url === CAREERS_URL ? publisher : url === fivetranCareers ? canonical : JSON.stringify(inventory))
  } })
  assert.deepEqual(calls, [CAREERS_URL, fivetranCareers, feed, CAREERS_URL, fivetranCareers, feed]
    .map(url => [url, 'GET', 'manual', 'omit']))
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, 101)
  assert.equal(jobs[0].source, 'fivetran')
  assert.equal(jobs[0].company, 'Fivetran')
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].postingDate, '2026-12-03')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(jobs.nativeCollectionEvidence.heldIndiaVacancyCount, 1)
  assert.deepEqual(readInventoryDelegationEvidence(jobs).sources, ['fivetran'])
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('registered dbt Labs holds changed native roles during closing verification', async () => {
  let nativeReads = 0
  await assert.rejects(runner().run({ now: () => date, async fetchImpl(url) {
    if (url === CAREERS_URL) return response(url, publisher)
    if (url === fivetranCareers) return response(url, canonical)
    assert.equal(url, feed)
    nativeReads++
    const jobs = nativeReads === 1 ? inventory.jobs : [{ ...inventory.jobs[0], title: 'Changed role' }, inventory.jobs[1]]
    return response(url, JSON.stringify({ ...inventory, jobs }))
  } }), /roster disagrees with a current Fivetran native role/)
  assert.equal(nativeReads, 2)
})

test('registered dbt Labs preserves a terminal native denial with no further reads', async () => {
  const calls = []
  await assert.rejects(runner().run({ now: () => date, async fetchImpl(url) {
    calls.push(url)
    if (url === CAREERS_URL) return response(url, publisher)
    if (url === fivetranCareers) return response(url, canonical)
    assert.equal(url, feed)
    return response(url, null, 403)
  } }), error => error.httpStatus === 403 && error.failureKind === 'blocked_or_access_denied'
    && error.nativeCollectionEvidence.originalResponses.at(-1).status === 403)
  assert.deepEqual(calls, [CAREERS_URL, fivetranCareers, feed])
})
